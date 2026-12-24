import SwiftUI

/// Changes the password of the person signed in. As on the website, they sign in again afterwards.
struct ChangePasswordView: View {
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var rules: [PasswordRule] = []
    @State private var loaded = false
    @State private var current = ""
    @State private var password = ""
    @State private var again = ""
    @State private var visible = false
    @State private var message = ""
    @State private var problem = ""
    @State private var busy = false

    private var ready: Bool { loaded && !current.isEmpty && !password.isEmpty && password == again && rules.allSatisfy { $0.test(password) } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                field("Current password", $current, .password)
                field("New password", $password, .newPassword)
                ForEach(rules) { rule in
                    let met = rule.test(password)
                    Label(rule.label, systemImage: met ? "checkmark.circle.fill" : "circle").font(.footnote).foregroundColor(met ? .good : .muted)
                }
                field("Confirm new password", $again, .newPassword)
                if !again.isEmpty, again != password { Notice(text: "Passwords do not match.", error: true) }
                Toggle("Show passwords", isOn: $visible).font(.subheadline).foregroundColor(.navy)
                Button { Task { await save() } } label: { if busy { ProgressView().tint(.white) } else { Text("Change password") } }.buttonStyle(FilledButton()).disabled(busy || !ready)
                Text("You will be signed out and need to sign in again.").font(.footnote).foregroundColor(.muted)
                Button("Forgot your current password? Email me a link") { Task { await sendLink() } }.font(.footnote.weight(.semibold)).disabled(busy)
                if !message.isEmpty { Notice(text: message) }
                if !problem.isEmpty { Notice(text: problem, error: true) }
                if !loaded, !problem.isEmpty { Button("Try again") { Task { await load() } }.buttonStyle(OutlineButton()) }
            }
            .card()
            .padding(16)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(PageBackground())
        .navigationTitle("Change password").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(busy) } }
        .interactiveDismissDisabled(busy)
        .task { await load() }
    }

    private func field(_ title: String, _ text: Binding<String>, _ type: UITextContentType) -> some View {
        Group { if visible { TextField(title, text: text) } else { SecureField(title, text: text) } }
            .textContentType(type).textInputAutocapitalization(.never).autocorrectionDisabled()
            .modifier(InputBox())
    }

    private func load() async {
        problem = ""
        do { rules = try await API.shared.passwordRules(); loaded = true }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do {
            try await API.shared.changePassword(from: current, to: password)
            let email = API.shared.signInEmail ?? ""
            dismiss()
            await session.signOut()
            session.returnToSignIn("Your password is changed. Sign in with your new password.", email: email)
        } catch { problem = error.localizedDescription }
    }

    private func sendLink() async {
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do {
            try await session.sendPasswordLink()
            message = "Check your inbox and spam folder for a link to change your password."
        } catch { problem = error.localizedDescription }
    }
}
