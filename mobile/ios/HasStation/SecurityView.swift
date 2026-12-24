import SwiftUI

/// Passkeys saved for this account, and the emailed link that changes the password.
struct SecurityView: View {
    @EnvironmentObject private var session: Session
    @State private var passkeys: [JSON]?
    @State private var message = ""
    @State private var problem = ""
    @State private var busy = false
    @State private var needsPasskey = false
    @State private var removing: JSON?

    var body: some View {
        Form {
            Section {
                if passkeys == nil, problem.isEmpty { ProgressView() }
                ForEach(passkeys ?? []) { passkey in
                    HStack {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(passkey.name.text).foregroundColor(.navy)
                            Text("Added \(day(passkey.created)) · " + (passkey.lastUsed.exists ? "Last used \(day(passkey.lastUsed))" : "Not used yet")).font(.footnote).foregroundColor(.muted)
                        }
                        Spacer()
                        if (passkeys?.count ?? 0) > 1 { Button("Remove", role: .destructive) { removing = passkey }.buttonStyle(.borderless) }
                    }
                }
                Button("Add this iPhone") { Task { await perform { try await session.addPasskey(); await load(); message = "Passkey added." } } }
            } header: { Text("Passkeys") } footer: { Text("Each phone, computer, or security key can have its own passkey. The last one cannot be removed.") }
            Section {
                Button("Email me a password link") { Task { await sendLink() } }
            } header: { Text("Password") } footer: { Text("We will send a link to set or change your password to your login email.") }
            if needsPasskey { Button("Verify with Face ID again") { Task { await perform { try await session.confirmPasskey(); needsPasskey = false; await load() } } } }
            if !problem.isEmpty { Notice(text: problem, error: true) }
            if !message.isEmpty { Notice(text: message) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Sign-in & security").navigationBarTitleDisplayMode(.inline)
        .task { await load() }
        .confirmationDialog("Remove this passkey? Other signed-in devices will need to verify again.", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible, presenting: removing) { passkey in
            Button("Remove", role: .destructive) { Task { await perform { _ = try await API.shared.load("/auth-api/credentials/remove", body: ["id": passkey.id]); await load(); message = "Passkey removed." } } }
        }
    }

    private func day(_ value: JSON) -> String {
        let date = value.raw is NSNumber ? Date(timeIntervalSince1970: Double(value.int) / 1000) : ServerDate.parse(value.text)
        return date.map { $0.formatted(date: .abbreviated, time: .omitted) } ?? ""
    }

    private func load() async {
        do { passkeys = try await API.shared.load("/auth-api/credentials").credentials.list; problem = "" }
        catch { if !Task.isCancelled { show(error) } }
    }

    private func sendLink() async {
        guard let email = API.shared.signInEmail else { problem = "Your login email is not available. Please sign in again."; return }
        await perform {
            _ = try await API.shared.data("/auth-api/password-reset", body: ["email": email], signedIn: false)
            message = "Check your inbox and spam folder for a link to change your password."
        }
    }

    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do { try await work() } catch { show(error) }
    }

    private func show(_ error: Error) {
        if error is Passkey.Cancelled { return }
        if let code = (error as? APIError)?.code { needsPasskey = ["PASSKEY_REAUTH_REQUIRED", "REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(code) }
        problem = error.localizedDescription
    }
}
