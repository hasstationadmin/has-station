import SwiftUI

/// Which PBB parts LAX/OPS does for the airline accounts, while they are edited (the website's OPS duties dialog).
struct OpsDutyDraft: Equatable {
    struct Key: Hashable {
        var account: String
        var type: String
        var role: String
    }
    /// nil means every flight of that direction, also ones added later.
    private(set) var duties: [Key: Set<String>?] = [:]

    init(_ rules: JSON) {
        for rule in rules.list {
            let flights: Set<String>? = rule.flights.exists ? Set(rule.flights.list.map(\.text)) : nil
            duties.updateValue(flights, forKey: Key(account: rule.account.text, type: rule.type.text, role: rule.role.text))
        }
    }

    func hasDuty(_ account: String) -> Bool { duties.keys.contains { $0.account == account } }
    func all(_ key: Key) -> Bool { if let flights = duties[key] { return flights == nil } else { return false } }
    func does(_ key: Key, _ flight: String) -> Bool { all(key) || flights(key).contains(flight) }
    func flights(_ key: Key) -> Set<String> { (duties[key] ?? nil) ?? [] }

    mutating func setAll(_ key: Key, _ on: Bool) { if on { duties.updateValue(nil, forKey: key) } else { duties.removeValue(forKey: key) } }
    mutating func set(_ key: Key, _ flight: String, _ on: Bool) {
        var next = flights(key)
        if on { next.insert(flight) } else { next.remove(flight) }
        if next.isEmpty { duties.removeValue(forKey: key) } else { duties.updateValue(next, forKey: key) }
    }

    var body: [[String: Any]] {
        duties.map { key, flights in
            let list: Any = flights.map { Array($0).sorted() } ?? NSNull()
            return ["account": key.account, "type": key.type, "role": key.role, "flights": list]
        }
    }
}

/// Only for the person the server allows (canManageOpsDuty); the server checks every save again.
struct OpsDutiesForm: View {
    @Environment(\.dismiss) private var dismiss
    var saved: () async -> Void
    @State private var reply: JSON?
    @State private var draft = OpsDutyDraft(JSON())
    @State private var original = OpsDutyDraft(JSON())
    @State private var account = ""
    @State private var problem = ""
    @State private var busy = false
    @State private var leaving = false
    private let path = "/has-pbb-api/dashboard/ops-duty"

    var body: some View {
        Form {
            if !problem.isEmpty { Notice(text: problem, error: true) }
            if let reply {
                Section {
                    Picker("Account", selection: $account) {
                        ForEach(reply.accounts.list.map(\.text), id: \.self) { name in Text(draft.hasDuty(name) ? name + " · has OPS duties" : name).tag(name) }
                    }
                } footer: { Text("Choose what LAX/OPS does. It counts in the OPS box and no longer in the airline account.") }
                direction(reply, "arrival", "Arrivals")
                direction(reply, "departure", "Departures")
            }
        }
        .wavePage()
        .disabled(busy)
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle("OPS duties").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { if draft != original { leaving = true } else { dismiss() } } }
            ToolbarItem(placement: .confirmationAction) { if busy { ProgressView() } else { Button("Save") { Task { await save() } }.disabled(draft == original) } }
        }
        .interactiveDismissDisabled(draft != original)
        .confirmationDialog("Discard unsaved OPS duties?", isPresented: $leaving, titleVisibility: .visible) { Button("Discard", role: .destructive) { dismiss() } }
        .task { await load() }
    }

    private func direction(_ reply: JSON, _ type: String, _ title: String) -> some View {
        let driver = OpsDutyDraft.Key(account: account, type: type, role: "driver"), spotter = OpsDutyDraft.Key(account: account, type: type, role: "spotter")
        return Section(title) {
            HStack {
                Text("All \(title.lowercased())").bold().foregroundColor(.navy)
                Spacer()
                chip("Driver", draft.all(driver), title) { draft.setAll(driver, !draft.all(driver)) }
                chip("Spotter", draft.all(spotter), title) { draft.setAll(spotter, !draft.all(spotter)) }
            }
            ForEach(flights(reply, type, driver, spotter), id: \.number) { flight in
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(flight.number).foregroundColor(.navy)
                        Text(flight.time).font(.footnote).foregroundColor(.muted)
                    }
                    Spacer()
                    chip("Driver", draft.does(driver, flight.number), flight.number) { draft.set(driver, flight.number, !draft.does(driver, flight.number)) }.disabled(draft.all(driver))
                    chip("Spotter", draft.does(spotter, flight.number), flight.number) { draft.set(spotter, flight.number, !draft.does(spotter, flight.number)) }.disabled(draft.all(spotter))
                }
            }
        }
        .buttonStyle(.borderless)
    }

    /// The account's flights in time order. A saved flight that left Flight Config stays, so it can be taken off.
    private func flights(_ reply: JSON, _ type: String, _ driver: OpsDutyDraft.Key, _ spotter: OpsDutyDraft.Key) -> [(number: String, time: String)] {
        var rows: [(number: String, time: String)] = []
        for flight in reply.flights.list where flight.account.text == account && flight.type.text == type {
            if !rows.contains(where: { $0.number == flight.flightNo.text }) { rows.append((number: flight.flightNo.text, time: flight.time.text.isEmpty ? "—" : flight.time.text)) }
        }
        rows.sort { $0.time < $1.time }
        let gone = original.flights(driver).union(original.flights(spotter)).union(draft.flights(driver)).union(draft.flights(spotter)).filter { number in !rows.contains { $0.number == number } }
        return rows + gone.sorted().map { (number: $0, time: "Not in schedule") }
    }

    private func chip(_ role: String, _ on: Bool, _ name: String, _ change: @escaping () -> Void) -> some View {
        Button(action: change) {
            Label(role, systemImage: on ? "checkmark.square.fill" : "square").font(.subheadline).foregroundColor(on ? .brand : .muted).frame(minHeight: 44)
        }
        .accessibilityLabel("\(name) \(role)").accessibilityAddTraits(on ? .isSelected : [])
    }

    private func load() async {
        do {
            let latest = try await API.shared.load(path)
            reply = latest
            draft = OpsDutyDraft(latest.rules)
            original = draft
            let names = latest.accounts.list.map(\.text)
            account = names.first(where: draft.hasDuty) ?? names.first ?? ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            _ = try await API.shared.load(path, body: ["revision": reply?.revision.int ?? 0, "rules": draft.body])
            dismiss()
            await saved()
        } catch { problem = error.localizedDescription }
    }
}
