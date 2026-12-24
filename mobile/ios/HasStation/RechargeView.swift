import SwiftUI
import QuickLook

/// Rechargeable hours: a month of daily charges. CBS and OPS keep one report for each LAX account they work for.
struct RechargeView: View {
    @EnvironmentObject private var session: Session
    @State private var month = ReportStore.thisMonth
    @State private var target = ""
    @State private var state: JSON?
    @State private var problem = ""
    @State private var busy = false
    @State private var document: URL?
    @State private var editing: Charge?
    @State private var naming: Naming?
    @State private var name = ""

    private struct Charge: Identifiable { var day: Int; var entry: JSON; var id: String { "\(day)|\(entry.id)" } }
    private enum Naming { case all, day(Int), role(Int) }
    private var path: String { "/has-report-api/rechargeable/" + month }
    private var query: String { target.isEmpty ? "" : "?targetAccount=" + (target.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? target) }

    var body: some View {
        List {
            Section {
                ReportMonthBar(month: $month, disabled: busy)
                let accounts = state?.departmentAccounts.list.map(\.text) ?? []
                if !accounts.isEmpty { Picker("Account", selection: $target) { ForEach(accounts, id: \.self) { Text("LAX / " + $0).tag($0) } } }
                if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            }
            if let state {
                totals(state)
                Section("Days") { ForEach(1...ReportMonth.days(month), id: \.self) { day in line(state, day) } }
            }
        }
        .wavePage()
        .buttonStyle(.borderless)
        .disabled(busy)
        .overlay { if state == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle("Rechargeable Hours").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if busy { ProgressView() }
            Button { editing = Charge(day: today, entry: JSON()) } label: { Image(systemName: "plus") }.disabled(state == nil).accessibilityLabel("New charge")
            Menu {
                Button { Task { await download() } } label: { Label("Download Excel", systemImage: "arrow.down.doc") }
                Button { ask(.all, state?.dayFlights["1"].text ?? "") } label: { Label("Set flight numbers", systemImage: "airplane") }
            } label: { Image(systemName: "ellipsis.circle") }.disabled(state == nil).accessibilityLabel("More")
        }
        .refreshable { await load() }
        .task(id: "\(month)|\(target)|\(session.workspace?.label ?? "")") { await load() }
        .sheet(item: $editing) { charge in
            if let state { NavigationStack { ChargeForm(state: state, path: path, query: query, draft: RechargeDraft(state: state, day: charge.day, entry: charge.entry)) { await load() } } }
        }
        .alert(heading, isPresented: Binding(get: { naming != nil }, set: { if !$0 { naming = nil } }), presenting: naming) { item in
            TextField(isRole(item) ? "Heading" : "SQ12/SQ11", text: $name).textInputAutocapitalization(.characters)
            Button("Save") { Task { await save(item) } }
            Button("Cancel", role: .cancel) {}
        } message: { item in if case .all = item { Text("Applies to every date and daily charge in this month. Existing flight numbers will be replaced.") } }
        .quickLookPreview($document)
    }

    private var today: Int { month == String(AccountStatistics.today.prefix(7)) ? Int(AccountStatistics.today.suffix(2)) ?? 1 : 1 }
    private var heading: String {
        switch naming {
        case .day(let day): return "Flights on day \(day)"
        case .role: return "Role heading"
        default: return "Flight numbers"
        }
    }
    private func isRole(_ item: Naming) -> Bool { if case .role = item { return true } else { return false } }
    private func ask(_ item: Naming, _ text: String) { name = text; naming = item }
    private func hours(_ value: Double) -> String { String(format: "%.2f h", value) }

    private func totals(_ state: JSON) -> some View {
        let days: [[Double]] = (1...ReportMonth.days(month)).map { day in state.totals["\(day)"].list.map(Self.number) }
        let sums: [Double] = (0..<max(1, state.roles.list.count * 4)).map { index in days.reduce(0.0) { result, day in day.indices.contains(index) ? result + day[index] : result } }
        let locked = state.scope.station.text == "LAX" && state.scope.account.text == "SQ"
        return Section {
            LabeledContent("Month total", value: hours(sums.reduce(0, +))).font(.headline)
            ForEach(Array(state.roles.list.enumerated()), id: \.offset) { index, role in roleTotals(state, index, role, sums, locked) }
        } footer: { Text("ST straight time · T5 overtime ×1.5 · DT double time ×2 · TRAIN training. These hours go into WWH.") }
    }

    private func roleTotals(_ state: JSON, _ index: Int, _ role: JSON, _ sums: [Double], _ locked: Bool) -> some View {
        let labels = state.roleLabels.list, title = JSON.first(labels.indices.contains(index) ? labels[index] : JSON(), role)
        let parts: [String] = RechargeDraft.categories.enumerated().map { offset, name in name + " " + String(format: "%.2f", sums[index * 4 + offset]) }
        return VStack(alignment: .leading, spacing: 4) {
            HStack {
                Text(title).foregroundColor(.navy)
                if !locked { Button { ask(.role(index), title) } label: { Image(systemName: "pencil") }.accessibilityLabel("Edit heading") }
            }
            Text(parts.joined(separator: " · ")).font(.footnote.monospacedDigit()).foregroundColor(.muted)
        }
    }

    private func line(_ state: JSON, _ day: Int) -> some View {
        let entries = state.entries.list.filter { $0.day.int == day }, flights = state.dayFlights["\(day)"].text
        let total = state.totals["\(day)"].list.map(Self.number).reduce(0, +)
        return Group {
            if entries.count > 1 {
                DisclosureGroup { ForEach(Array(entries.enumerated()), id: \.offset) { index, entry in
                    Button(chargeTitle(index, entry)) { editing = Charge(day: day, entry: entry) }
                } } label: { label(day, flights, "\(entries.count) charges", total) }
            } else {
                Button { editing = Charge(day: day, entry: entries.first ?? JSON()) } label: { label(day, flights, entries.isEmpty ? "" : "1 charge", total) }
            }
        }
        .swipeActions(edge: .leading) { Button("Flights") { ask(.day(day), flights) } }
        .contextMenu { Button("Edit flight numbers") { ask(.day(day), flights) } }
    }

    private static func number(_ value: JSON) -> Double { (value.raw as? NSNumber)?.doubleValue ?? 0 }

    private func chargeTitle(_ index: Int, _ entry: JSON) -> String {
        let total = entry.lines.list.map { Self.number($0.hours) }.reduce(0, +), flight = JSON.first(entry.flight, JSON("No flight"))
        return "Charge \(index + 1) · \(flight) · \(hours(total))"
    }

    private func label(_ day: Int, _ flights: String, _ charges: String, _ total: Double) -> some View {
        HStack {
            Text("\(day)").font(.headline).foregroundColor(.navy).frame(width: 30, alignment: .leading)
            Text(JSON.first(JSON([flights, charges].filter { !$0.isEmpty }.joined(separator: " · ")), JSON("No charge"))).font(.subheadline).foregroundColor(.muted).multilineTextAlignment(.leading)
            Spacer()
            Text(hours(total)).font(.subheadline.monospacedDigit()).foregroundColor(total > 0 ? .navy : .muted)
        }
        .contentShape(Rectangle())
    }

    private func load() async {
        let wanted = path + query
        if state?.month.text != month { state = nil }
        do {
            let latest = try await API.shared.load(wanted)
            guard wanted == path + query, !Task.isCancelled else { return }
            let accounts = latest.departmentAccounts.list.map(\.text)
            if accounts.isEmpty, !target.isEmpty { target = ""; return }
            if let first = accounts.first, !accounts.contains(target) { target = first; return }
            state = latest
            problem = ""
        } catch { if wanted == path + query, !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save(_ item: Naming) async {
        guard let state else { return }
        var body: [String: Any] = ["revision": state.revision.int]
        switch item {
        case .all: body["allFlights"] = name
        case .day(let day): body["dayFlight"] = ["day": day, "flight": name] as [String: Any]
        case .role(let index):
            var labels = state.roleLabels.list.map(\.text)
            if labels.count != state.roles.list.count { labels = state.roles.list.map { $0.text.uppercased() } }
            guard !name.trimmingCharacters(in: .whitespaces).isEmpty else { return }
            labels[index] = name
            body["roleLabels"] = labels
        }
        busy = true
        defer { busy = false }
        do { _ = try await API.shared.load(path + query, body: body); await load() } catch { problem = error.localizedDescription }
    }

    private func download() async {
        busy = true
        defer { busy = false }
        let scope = state?.scope ?? JSON()
        do { document = try await API.shared.file(path + "/export" + query, name: JSON.joined(scope.station, JSON(target), scope.account, JSON("Recharge"), JSON(month), by: "_") + ".xlsx") } catch { problem = error.localizedDescription }
    }
}

/// One daily log: flights, reason and each person's hours.
private struct ChargeForm: View {
    @Environment(\.dismiss) private var dismiss
    var state: JSON
    var path: String
    var query: String
    @State var draft: RechargeDraft
    var saved: () async -> Void
    @State private var changed = false
    @State private var leaving = false
    @State private var deleting = false
    @State private var busy = false
    @State private var problem = ""
    @State private var document: URL?
    @State private var legs = 1

    private func roleLabel(_ index: Int) -> String { state.roleLabels.list.indices.contains(index) ? state.roleLabels.list[index].text : draft.roles[index] }

    var body: some View {
        Form {
            if !problem.isEmpty { Notice(text: problem, error: true) }
            dateSection
            ForEach(0..<legs, id: \.self) { leg in legSection(leg) }
            if legs < 4 { Button { legs += 1 } label: { Label("Add flight", systemImage: "plus") } }
            reasonSection
            peopleSection
            if draft.monthly { allocations }
            if !draft.id.isEmpty { Button("Delete charge", role: .destructive) { deleting = true } }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle(draft.id.isEmpty ? "New charge" : "Edit charge").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { if changed { leaving = true } else { dismiss() } } }
            ToolbarItemGroup(placement: .confirmationAction) {
                if busy { ProgressView() } else {
                    Button { Task { await run(printPage) } } label: { Image(systemName: "printer") }.accessibilityLabel("Print for signature")
                    Button("Save") { Task { await run(save) } }
                }
            }
        }
        .interactiveDismissDisabled(changed)
        .onAppear { legs = max(legs, usedLegs()) }
        .onChange(of: draft.people) { _ in changed = true }
        .onChange(of: draft.fields) { _ in changed = true }
        .onChange(of: draft.reason) { _ in changed = true }
        .onChange(of: draft.day) { _ in changed = true }
        .onChange(of: draft.allocations) { _ in changed = true }
        .onChange(of: draft.monthly) { on in changed = true; if on { draft.day = ReportMonth.days(draft.month) } }
        .confirmationDialog("Discard unsaved charge changes?", isPresented: $leaving, titleVisibility: .visible) { Button("Discard", role: .destructive) { dismiss() } }
        .confirmationDialog("Delete this charge and update WWH?", isPresented: $deleting, titleVisibility: .visible) { Button("Delete charge", role: .destructive) { Task { await run(remove) } } }
        .quickLookPreview($document)
    }

    private var dateSection: some View {
        let title = ReportMonth.title(draft.month)
        return Section {
            Picker("Date", selection: $draft.day) { ForEach(1...ReportMonth.days(draft.month), id: \.self) { day in Text("\(title) \(day)").tag(day) } }.disabled(draft.monthly)
            Toggle("Monthly charge", isOn: $draft.monthly)
        } footer: { Text(draft.monthly ? "Shown on the last day and divided over the WWH periods below." : "Turn on to divide one charge over the WWH periods.") }
    }

    private func legSection(_ leg: Int) -> some View {
        let names: [String] = RechargeDraft.legs[leg]
        return Section("Flight \(leg + 1)") {
            ForEach(names.indices, id: \.self) { index in
                LabeledContent(RechargeDraft.legLabels[index]) {
                    TextField(index == 0 ? "SQ12" : "", text: field(names[index])).multilineTextAlignment(.trailing).autocorrectionDisabled().textInputAutocapitalization(.characters)
                }
            }
        }
    }

    private var reasonSection: some View {
        Section {
            TextField("Reason for delay / recharge", text: $draft.reason, axis: .vertical).lineLimit(2...8)
        } header: { Text("Reason for delay / recharge") } footer: { Text("STA and STD become the default for other dates. Later changes apply only to this date.") }
    }

    private var peopleSection: some View {
        let roles: [String] = draft.roles.indices.map { roleLabel($0) }
        return Section("Hours · " + String(format: "%.2f h", draft.total)) {
            ForEach($draft.people) { $person in
                NavigationLink { PersonHours(person: $person, roles: roles) } label: { LabeledContent(person.name.isEmpty ? "Name missing" : person.name, value: String(format: "%.2f h", person.total)) }
            }
            .onDelete { draft.people.remove(atOffsets: $0) }
            Button { if draft.addPerson() == nil { problem = "This daily log is full. Add another charge for the same date." } } label: { Label("Add person", systemImage: "person.badge.plus") }
        }
    }

    /// How many flights the saved charge already uses.
    private func usedLegs() -> Int {
        var used = 1
        for (index, names) in RechargeDraft.legs.enumerated() where names.contains(where: { draft.fields[$0]?.isEmpty == false }) { used = index + 1 }
        return used
    }

    private var allocations: some View {
        ForEach(0..<4, id: \.self) { category in
            Section {
                ForEach(Array(state.periods.list.enumerated()), id: \.offset) { index, period in
                    LabeledContent(period.label.text) { TextField("0", text: $draft.allocations[category][index]).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
                }
            } header: { Text(RechargeDraft.categories[category] + " by WWH period") } footer: { Text(String(format: "%.2f of %.2f hours divided", draft.allocated(category), draft.charged(category))) }
        }
    }

    private func field(_ name: String) -> Binding<String> { Binding(get: { draft.fields[name] ?? "" }, set: { draft.fields[name] = $0 }) }

    private func run(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        do { try await work() } catch { problem = error.localizedDescription }
    }

    private func save() async throws {
        var body: [String: Any] = ["revision": state.revision.int, "entry": try draft.body()]
        if !draft.id.isEmpty { body["id"] = draft.id }
        _ = try await API.shared.load(path + query, body: body)
        await saved()
        dismiss()
    }

    private func remove() async throws {
        _ = try await API.shared.load(path + query, body: ["revision": state.revision.int, "id": draft.id, "remove": true])
        await saved()
        dismiss()
    }

    /// The server's own PDF of this log, to print or share for the signature.
    private func printPage() async throws {
        let reply = try await API.shared.load(path + "/print" + query, body: ["entry": try draft.body()])
        guard let page = Data(base64Encoded: reply.pdf.text), !page.isEmpty else { throw APIError(message: "Unable to open the print PDF.") }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("Recharge_\(draft.month)-\(String(format: "%02d", draft.day)).pdf")
        try page.write(to: url, options: .completeFileProtection)
        document = url
    }
}

private struct PersonHours: View {
    @Binding var person: RechargeDraft.Person
    var roles: [String]

    var body: some View {
        Form {
            Section { TextField("Name", text: $person.name).textContentType(.name).autocorrectionDisabled(); TextField("Remarks", text: $person.remark, axis: .vertical) }
            ForEach(roles.indices, id: \.self) { role in
                Section(roles[role]) {
                    ForEach(0..<4, id: \.self) { category in
                        LabeledContent(["Straight time", "Overtime", "Double time", "Training"][category]) { TextField("0", text: hours(role * 4 + category)).keyboardType(.decimalPad).multilineTextAlignment(.trailing) }
                    }
                }
            }
        }
        .wavePage()
        .navigationTitle(person.name.isEmpty ? "Person" : person.name).navigationBarTitleDisplayMode(.inline)
    }

    private func hours(_ index: Int) -> Binding<String> { Binding(get: { person.hours[index] ?? "" }, set: { person.hours[index] = $0.isEmpty ? nil : $0 }) }
}
