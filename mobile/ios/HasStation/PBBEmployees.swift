import SwiftUI

/// The Employees part of Config: everyone's PBB IDs and dates in one account.
struct PBBEmployeesSection: View {
    var scope: Workspace
    var saved: () async -> Void
    @State private var reply: JSON?
    @State private var query = ""
    @State private var problem = ""

    private var path: String { "/employee-admin-api/pbb?station=\(scope.station)&account=\(scope.account)" }
    private var people: [JSON] {
        let wanted = query.trimmingCharacters(in: .whitespaces)
        let all = reply?.employees.list ?? []
        return wanted.isEmpty ? all : all.filter { JSON.joined($0.name, $0.nickname, $0.station, $0.account, $0.pbbId, $0.pbbMscId, by: " ").localizedCaseInsensitiveContains(wanted) }
    }

    var body: some View {
        Section {
            TextField("Name or PBB ID", text: $query).autocorrectionDisabled().textInputAutocapitalization(.never)
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            else if reply == nil { ProgressView().frame(maxWidth: .infinity) }
            else if people.isEmpty { Text("No employees found.").foregroundColor(.muted) }
            ForEach(people) { person in
                NavigationLink {
                    PBBEmployeeForm(person: person, path: path, revision: reply?.revision.int ?? 0, showsMsc: Self.showsMsc(person, reply)) { latest in
                        reply = latest
                        await saved()
                    }
                } label: { row(person) }
            }
        }
        .task(id: scope) { await load() }
    }

    private static func showsMsc(_ person: JSON, _ reply: JSON?) -> Bool {
        person.station.text.uppercased() == "LAX" && !(reply?.canViewMsc.exists == true && reply?.canViewMsc.bool == false)
    }

    private func row(_ person: JSON) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Avatar(profile: Profile(name: person.name.text, avatar: person.avatar.text), size: 44)
            VStack(alignment: .leading, spacing: 4) {
                Text(person.shownName).font(.headline).foregroundColor(.navy)
                Text(JSON.joined(person.position, person.station, person.account, by: " · ")).font(.subheadline).foregroundColor(.muted)
                if PBBLicenses.isTrainingStation(person.station.text) {
                    Text(PBBEmployeeForm.trained(person) ? "Training completion confirmed." : "Training completion not confirmed").font(.footnote).foregroundColor(PBBEmployeeForm.trained(person) ? .good : .muted)
                } else {
                    certificate("TBIT", person.pbbId.text, person.pbbExpiry.text)
                    certificate("MSC", person.pbbMscId.text, person.pbbMscExpiry.text)
                    if [person.pbbId, person.pbbExpiry, person.pbbMscId, person.pbbMscExpiry].allSatisfy(\.text.isEmpty) { Text("No PBB certificate recorded").font(.footnote).foregroundColor(.muted) }
                }
            }
        }
    }

    @ViewBuilder private func certificate(_ terminal: String, _ id: String, _ expiry: String) -> some View {
        if !id.isEmpty || !expiry.isEmpty {
            let today = Self.day(0), expired = !expiry.isEmpty && expiry < today, soon = !expiry.isEmpty && !expired && expiry < Self.day(3)
            Text("\(terminal) \(id.isEmpty ? "Not set" : id) · \(expiry.isEmpty ? "No date" : (expired ? "Expired " : soon ? "Expires soon " : "Valid to ") + expiry)")
                .font(.footnote.weight(expired || soon ? .semibold : .regular)).foregroundColor(expired ? .bad : soon ? .amber : .muted)
        }
    }

    /// Today in Los Angeles, or the same day some months later, as yyyy-MM-dd.
    private static func day(_ months: Int) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "America/Los_Angeles")!
        let parts = calendar.dateComponents([.year, .month, .day], from: calendar.date(byAdding: .month, value: months, to: Date()) ?? Date())
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }

    private func load() async {
        do { reply = try await API.shared.load(path); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

struct PBBEmployeeForm: View {
    var person: JSON
    var path: String
    var revision: Int
    var showsMsc: Bool
    var changed: (JSON) async -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var fields: [String: String]
    @State private var problem = ""
    @State private var busy = false
    private let original: [String: String]

    init(person: JSON, path: String, revision: Int, showsMsc: Bool, changed: @escaping (JSON) async -> Void) {
        self.person = person
        self.path = path
        self.revision = revision
        self.showsMsc = showsMsc
        self.changed = changed
        let keys = ["pbbId", "pbbExpiry"] + (showsMsc ? ["pbbMscId", "pbbMscExpiry"] : [])
        original = Dictionary(uniqueKeysWithValues: keys.map { ($0, person[$0].text) })
        _fields = State(initialValue: original)
    }

    static func trained(_ person: JSON) -> Bool { person.pbbId.text == PBBLicenses.trainingID && person.pbbExpiry.text == PBBLicenses.trainingExpiry }

    private var editable: Bool { person.canEdit.bool }

    var body: some View {
        Form {
            Section {
                VStack(alignment: .leading, spacing: 3) {
                    Text(person.shownName).font(.title3.bold()).foregroundColor(.navy)
                    Text(JSON.joined(person.position, person.station, person.account, by: " · ")).foregroundColor(.muted)
                }
            }
            if PBBLicenses.isTrainingStation(person.station.text) {
                Section("PBB training") {
                    Toggle("Training completion confirmed", isOn: Binding(
                        get: { fields["pbbId"] == PBBLicenses.trainingID && fields["pbbExpiry"] == PBBLicenses.trainingExpiry },
                        set: { fields["pbbId"] = $0 ? PBBLicenses.trainingID : ""; fields["pbbExpiry"] = $0 ? PBBLicenses.trainingExpiry : "" }))
                        .disabled(!editable)
                }
            } else {
                certificate(showsMsc ? "TBIT" : "PBB certificate", "pbbId", "pbbExpiry")
                if showsMsc { certificate("MSC", "pbbMscId", "pbbMscExpiry") }
            }
            if !editable { Text("You can view this employee’s PBB settings.").foregroundColor(.muted) }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("PBB settings").navigationBarTitleDisplayMode(.inline)
        .interactiveDismissDisabled(fields != original)
        .toolbar { if editable { ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(busy || fields == original) } } }
    }

    private func certificate(_ title: String, _ id: String, _ expiry: String) -> some View {
        Section(title) {
            if editable { LabeledContent("PBB ID") { TextField("PBB ID", text: binding(id)).multilineTextAlignment(.trailing) } }
            else { LabeledContent("PBB ID", value: fields[id]?.isEmpty == false ? fields[id]! : "—") }
            ExpiryRow(title: "Valid through", value: binding(expiry), editable: editable)
        }
    }

    private func binding(_ key: String) -> Binding<String> { Binding(get: { fields[key] ?? "" }, set: { fields[key] = $0 }) }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            var body: [String: Any] = fields
            body["id"] = person.id
            body["revision"] = revision
            let latest = try await API.shared.load(path, body: body)
            await changed(latest)
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}
