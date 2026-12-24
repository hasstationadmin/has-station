import SwiftUI
import QuickLook

/// The emergency calls, the same list as the website's emergency-notification-model.js.
struct EPNCall: Identifiable {
    var id: Int
    var ordinal: String
    var title: String
    var titles: [String] = []
    var hasName = true
    var picksManager = false
    var nameKey: String { "call\(id)Name" }
    var phoneKey: String { "call\(id)Phone" }
    var titleKey: String { "call\(id)Title" }

    static let all = [
        EPNCall(id: 1, ordinal: "1st", title: "Airport Police", hasName: false),
        EPNCall(id: 2, ordinal: "2nd", title: "Account Business Manager", titles: ["Account Business Manager", "Sr. Supervisor"]),
        EPNCall(id: 3, ordinal: "3rd", title: "Client Station Manager", titles: ["Client Station Manager", "Duty Manager"]),
        EPNCall(id: 4, ordinal: "4th", title: "Regional Operation Manager", titles: ["Regional Operation Manager", "General Manager", "Airport Operations Manager"], picksManager: true),
        EPNCall(id: 5, ordinal: "5th", title: "Corporate Safety Manager"),
        EPNCall(id: 6, ordinal: "6th", title: "VP of Operations"),
        EPNCall(id: 7, ordinal: "7th", title: "VP of Human Resources"),
    ]
}

struct EPNContent {
    var revision: Int
    var canEdit: Bool
    var scope: String
    var values: [String: Any]
    var contacts: [String: String] = [:]
    var managers: [String]

    init(_ json: [String: Any]) {
        revision = json["revision"] as? Int ?? 0
        canEdit = json["canEdit"] as? Bool ?? false
        let place = json["scope"] as? [String: Any]
        scope = [place?["station"], place?["account"]].compactMap { $0 as? String }.joined(separator: " / ")
        values = json["values"] as? [String: Any] ?? [:]
        // The server already fills in older procedures and defaults, so no names or numbers are kept in the app.
        let filled = json["contacts"] as? [String: Any] ?? [:]
        for call in EPNCall.all {
            contacts[call.phoneKey] = filled[call.phoneKey] as? String ?? ""
            if call.hasName { contacts[call.nameKey] = filled[call.nameKey] as? String ?? "" }
            if let first = call.titles.first { contacts[call.titleKey] = (filled[call.titleKey] as? String).flatMap { call.titles.contains($0) ? $0 : nil } ?? first }
        }
        managers = (json["directory"] as? [[String: Any]] ?? []).compactMap { $0["name"] as? String }
        managers = Array(Set(managers + [contacts["call4Name"] ?? ""]).filter { !$0.isEmpty }).sorted()
    }

    func title(_ call: EPNCall) -> String { contacts[call.titleKey] ?? call.title }
}

struct EPNView: View {
    @Environment(\.tabShown) private var shown
    @EnvironmentObject private var session: Session
    @State private var content: EPNContent?
    @State private var problem = ""
    @State private var document: URL?
    @State private var busy = false
    @State private var editing = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                HStack { Text("Emergency Notification Procedure").font(.title2.bold()).foregroundColor(.navy); Spacer(); WorkspaceMenu() }
                if let content {
                    HStack {
                        Text(content.scope).font(.subheadline).foregroundColor(.muted)
                        Spacer()
                        if content.canEdit { Button("Edit") { editing = true }.buttonStyle(OutlineButton()) }
                        if content.revision > 0 { Button("PDF") { Task { await openPDF() } }.buttonStyle(OutlineButton()).disabled(busy) }
                    }
                    if content.revision == 0 { Notice(text: "Emergency contacts have not been set up for this account.").card() }
                    else { ForEach(EPNCall.all) { row($0, content) } }
                } else if problem.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
                if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            }
            .padding(16)
        }
        // Without a navigation bar a scrolled page would run under the clock.
        .clipped()
        .refreshable { await load() }
        .background(PageBackground())
        .task(id: session.workspace) { content = nil; await load() }
        .onChange(of: shown) { now in if now { Task { await load() } } }
        .quickLookPreview($document)
        .sheet(isPresented: $editing) { if let content { EPNEditor(content: content) { Task { await load() } } } }
    }

    private func row(_ call: EPNCall, _ content: EPNContent) -> some View {
        let phone = content.contacts[call.phoneKey] ?? "", digits = phone.filter { $0.isASCII && $0.isNumber || $0 == "+" }
        let url = digits.count >= 3 ? URL(string: "tel:" + digits) : nil
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text("\(call.ordinal) CALL").font(.caption.bold()).foregroundColor(.bad)
                Text(content.title(call)).font(.headline).foregroundColor(.navy)
                if call.hasName { Text(content.contacts[call.nameKey].flatMap { $0.isEmpty ? nil : $0 } ?? "Name not set").foregroundColor(.navy) }
                // The number itself stays hidden; without a call button the row says why.
                if url == nil { Text(phone.isEmpty ? "Phone not set" : phone).font(.subheadline).foregroundColor(.muted) }
            }
            Spacer()
            if let url {
                Link(destination: url) { Image(systemName: "phone.fill").font(.title3).foregroundColor(.white).frame(width: 52, height: 52).background(Color.good, in: Circle()) }
                    .accessibilityLabel("Call \(content.title(call))")
            }
        }
        .card(16)
    }

    private func load() async {
        problem = ""
        do { content = EPNContent(try await API.shared.json("/has-report-api/checklist/emergency-notification/content")) }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func openPDF() async {
        busy = true
        defer { busy = false }
        do { document = try await API.shared.file("/has-report-api/checklist/emergency-notification/export", name: "Emergency_Notification_Procedure_\(content?.scope.replacingOccurrences(of: " / ", with: "_") ?? "").pdf") }
        catch { problem = error.localizedDescription }
    }
}

private struct EPNEditor: View {
    var content: EPNContent
    var saved: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var fields: [String: String] = [:]
    @State private var problem = ""
    @State private var busy = false
    @State private var discard = false

    var body: some View {
        NavigationStack {
            Form {
                ForEach(EPNCall.all) { call in
                    Section("\(call.ordinal) call · \(content.title(call))") {
                        if !call.titles.isEmpty { Picker("Title", selection: field(call.titleKey)) { ForEach(call.titles, id: \.self) { Text($0).tag($0) } } }
                        if call.picksManager {
                            Picker("Name", selection: field(call.nameKey)) {
                                Text("Select a manager").tag("")
                                ForEach(content.managers, id: \.self) { Text($0).tag($0) }
                            }
                        } else if call.hasName { TextField("Name", text: field(call.nameKey)).textContentType(.name) }
                        TextField("Phone", text: field(call.phoneKey)).keyboardType(.phonePad)
                    }
                }
                if !problem.isEmpty { Notice(text: problem, error: true) }
            }
            .wavePage()
            .navigationTitle(content.scope).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { if fields == content.contacts { dismiss() } else { discard = true } } }
                ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(busy) }
            }
        }
        .onAppear { if fields.isEmpty { fields = content.contacts } }
        .interactiveDismissDisabled(busy || fields != content.contacts)
        .confirmationDialog("Discard unsaved emergency contact changes?", isPresented: $discard, titleVisibility: .visible) { Button("Discard changes", role: .destructive) { dismiss() } }
    }

    private func field(_ key: String) -> Binding<String> { Binding(get: { fields[key] ?? "" }, set: { fields[key] = $0 }) }

    private func save() async {
        let clean = fields.mapValues { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        guard !clean.values.contains("") else { problem = "Fill in every name and phone number."; return }
        busy = true
        defer { busy = false }
        do {
            try await API.shared.json("/has-report-api/checklist/emergency-notification/content", body: ["revision": content.revision, "values": content.values.merging(clean) { $1 }])
            saved()
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}
