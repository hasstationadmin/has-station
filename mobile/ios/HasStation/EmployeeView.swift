import SwiftUI

/// The employee directory; the server decides who can be seen and what can be changed.
struct EmployeeView: View {
    @State private var people: [JSON]?
    @State private var query = ""
    @State private var problem = ""

    var body: some View {
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            ForEach(people ?? []) { person in
                NavigationLink { EmployeeDetail(id: person.id) { await load() } } label: {
                    HStack(spacing: 12) {
                        Avatar(profile: Profile(name: person.name.text, avatar: person.avatar.text), size: 44)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(person.name.text).font(.headline).foregroundColor(.navy)
                            Text(JSON.joined(person.position, person.station, person.account, by: " · ")).font(.subheadline).foregroundColor(.muted)
                        }
                    }
                }
            }
            if people?.isEmpty == true { Text("No employees match your search.").foregroundColor(.muted) }
        }
        .wavePage()
        .overlay { if people == nil, problem.isEmpty { ProgressView() } }
        .searchable(text: $query, prompt: "Name or email")
        .refreshable { await load() }
        .navigationTitle("Employee")
        .task(id: query) {
            if !query.isEmpty, (try? await Task.sleep(nanoseconds: 250_000_000)) == nil { return }
            await load()
        }
    }

    private func load() async {
        var search = URLComponents()
        search.queryItems = [URLQueryItem(name: "q", value: query)]
        do {
            let reply = try await API.shared.load("/employee-api/people?" + (search.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B"))
            guard !Task.isCancelled else { return }
            people = reply.people.list
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

struct EmployeeDetail: View {
    var id: String
    var changed: () async -> Void
    @State private var reply = JSON()
    @State private var fields: [String: String] = [:]
    @State private var accounts: [Workspace?] = []
    @State private var problem = ""
    @State private var saved = ""
    @State private var busy = false

    private var person: JSON { reply.employee }
    private var savedAccounts: [Workspace] { ([person] + person.additionalAccounts.list).map { Workspace(station: $0.station.text, account: $0.account.text) } }

    var body: some View {
        Form {
            if person.exists {
                Section {
                    HStack(spacing: 14) {
                        Avatar(profile: Profile(name: person.name.text, avatar: person.avatar.text), size: 60)
                        VStack(alignment: .leading, spacing: 3) {
                            Text(person.name.text).font(.title3.bold()).foregroundColor(.navy)
                            Text(person.position.text).foregroundColor(.muted)
                        }
                    }
                }
                profile
                certificates
                accountSlots
            } else if problem.isEmpty { ProgressView() }
            if !problem.isEmpty { Notice(text: problem, error: true) }
            if !saved.isEmpty { Label(saved, systemImage: "checkmark.circle.fill").foregroundColor(.good) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Employee profile").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { if !person.exists { await load() } }
    }

    private var profile: some View {
        Section("Profile") {
            entry("Full name", "name", person.canEdit.bool)
            entry("Preferred name", "nickname", person.canEdit.bool)
            entry("HAS email", "companyEmail", person.canEdit.bool).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            if person.canEdit.bool { saveButton("profile", ["name", "nickname", "companyEmail"]) }
        }
    }

    private var certificates: some View {
        let editable = person.canEditPbb.bool
        let keys = ["pbbId", "pbbExpiry", "pbbMscId", "pbbMscExpiry"].filter { person[$0].exists && (!$0.hasPrefix("pbbMsc") || person.station.text.uppercased() == "LAX") }
        return Section {
            ForEach(keys, id: \.self) { key in
                let title = ["pbbId": "PBB ID", "pbbExpiry": "Valid through", "pbbMscId": "MSC PBB ID", "pbbMscExpiry": "MSC valid through"][key] ?? key
                if key.hasSuffix("Expiry") { ExpiryRow(title: title, value: binding(key), editable: editable) } else { entry(title, key, editable) }
            }
            if editable { saveButton("pbb", keys) }
        } header: { Text("PBB settings") } footer: { if editable { Text("Enter each PBB ID together with its valid-through date.") } }
    }

    private var accountSlots: some View {
        let options = reply.assignment.available.list.map { Workspace(station: $0.station.text, account: $0.account.text) }
        return Section("Accounts") {
            ForEach(accounts.indices, id: \.self) { slot in
                let locked = options.isEmpty || slot == 0 && !reply.assignment.canChangeMain.bool
                let title = ["Main account", "Second account", "Third account"][slot]
                if locked { LabeledContent(title, value: accounts[slot]?.label ?? "None") }
                else {
                    Picker(title, selection: Binding(get: { accounts[slot] }, set: { accounts[slot] = $0 })) {
                        if slot > 0 { Text("None").tag(Workspace?.none) }
                        ForEach(Array(Set(options + [accounts[slot]].compactMap { $0 })).sorted { $0.label < $1.label }, id: \.self) { Text($0.label).tag(Workspace?.some($0)) }
                    }
                    .pickerStyle(.navigationLink)
                }
            }
            if !options.isEmpty { Button("Save accounts") { Task { await saveAccounts() } }.disabled(accounts.compactMap { $0 } == savedAccounts) }
        }
    }

    private func binding(_ key: String) -> Binding<String> { Binding(get: { fields[key] ?? "" }, set: { fields[key] = $0; saved = "" }) }

    @ViewBuilder private func entry(_ title: String, _ key: String, _ editable: Bool) -> some View {
        if editable { LabeledContent(title) { TextField(title, text: binding(key)).multilineTextAlignment(.trailing) } }
        else { LabeledContent(title, value: person[key].text.isEmpty ? "—" : person[key].text) }
    }

    private func saveButton(_ section: String, _ keys: [String]) -> some View {
        Button("Save changes") {
            Task { await save("", ["section": section, "changes": fields.filter { keys.contains($0.key) }], done: "Saved.") }
        }
        .disabled(keys.allSatisfy { fields[$0] == person[$0].text })
    }

    private func saveAccounts() async {
        let chosen = accounts.compactMap { $0 }
        guard Set(chosen).count == chosen.count else { problem = "Choose a different account for each slot."; return }
        var stations = reply.assignment.stations.list.map(\.text)
        if reply.assignment.canChangeStations.bool { for scope in chosen where !stations.contains(scope.station) { stations.append(scope.station) } }
        await save("/accounts", ["accounts": chosen.map { ["station": $0.station, "account": $0.account] }, "stations": stations], done: "Accounts saved.")
    }

    private func save(_ path: String, _ body: [String: Any], done: String) async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            let edits = fields, slots = accounts
            show(try await API.shared.load("/employee-api/people/" + id + path, body: body.merging(["revision": reply.revision.int]) { $1 }))
            // Keep what was typed in the other section.
            let sent = (body["changes"] as? [String: String]) ?? [:]
            for (key, value) in edits where sent[key] == nil { fields[key] = value }
            if path.isEmpty { accounts = slots }
            saved = done
            await changed()
        } catch { problem = error.localizedDescription }
    }

    private func load() async {
        do { show(try await API.shared.load("/employee-api/people/" + id)); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func show(_ latest: JSON) {
        reply = latest
        saved = ""
        fields = Dictionary(uniqueKeysWithValues: ["name", "nickname", "companyEmail", "pbbId", "pbbExpiry", "pbbMscId", "pbbMscExpiry"].map { ($0, person[$0].text) })
        accounts = savedAccounts
        while accounts.count < 3 { accounts.append(nil) }
    }
}

/// A valid-through date kept as the server's yyyy-MM-dd text; it can be empty.
struct ExpiryRow: View {
    var title: String
    @Binding var value: String
    var editable = true
    private static let format: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd"
        return format
    }()

    var body: some View {
        if !editable { LabeledContent(title, value: value.isEmpty ? "—" : value) }
        else if let date = Self.format.date(from: value) {
            HStack {
                DatePicker(title, selection: Binding(get: { date }, set: { value = Self.format.string(from: $0) }), displayedComponents: .date)
                Button { value = "" } label: { Image(systemName: "xmark.circle.fill").foregroundColor(.muted) }.buttonStyle(.borderless).accessibilityLabel("Clear date")
            }
        } else { LabeledContent(title) { Button("Set date") { value = Self.format.string(from: Date()) }.buttonStyle(.borderless) } }
    }
}
