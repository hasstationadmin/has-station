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
    @State private var asTable = false

    private struct Charge: Identifiable { var day: Int; var entry: JSON; var id: String { "\(day)|\(entry.id)" } }
    private enum Naming { case all, day(Int), role(Int) }
    private var path: String { "/has-report-api/rechargeable/" + month }
    private var query: String { target.isEmpty ? "" : "?targetAccount=" + (target.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? target) }

    var body: some View {
        ScrollView {
            VStack(spacing: 12) {
                heading
                if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
                if let state {
                    summary(state)
                    if asTable { RechargeMonthTable(state: state, month: month, open: { open($0) }, flights: { ask(.day($0), $1) }, role: { ask(.role($0), $1) }) } else { dates(state) }
                    Text("ST regular (straight) time · T5 overtime ×1.5 · DT double time ×2 · TRAIN training. These hours go into WWH.").font(.footnote).foregroundColor(.muted).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 10)
        }
        .background(PageBackground())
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
        .fullScreenCover(item: $editing) { charge in
            if let state { NavigationStack { DailyLog(state: state, path: path, query: query, entry: charge.entry, day: charge.day) { await load() } } }
        }
        .alert(question, isPresented: Binding(get: { naming != nil }, set: { if !$0 { naming = nil } }), presenting: naming) { item in
            TextField(isRole(item) ? "Heading" : "SQ12/SQ11", text: $name).textInputAutocapitalization(.characters)
            Button("Save") { Task { await save(item) } }
            Button("Cancel", role: .cancel) {}
        } message: { item in if case .all = item { Text("Applies to every date and daily charge in this month. Existing flight numbers will be replaced.") } }
        .quickLookPreview($document)
    }

    private var heading: some View {
        VStack(spacing: 8) {
            ReportMonthBar(month: $month, disabled: busy)
            let accounts = state?.departmentAccounts.list.map(\.text) ?? []
            HStack(spacing: 7) {
                Text("Account:").foregroundColor(Color(hex: 0x355779))
                if accounts.isEmpty { Text(JSON.joined(state?.scope.station ?? JSON(), state?.scope.account ?? JSON(), by: "/")).fontWeight(.bold).foregroundColor(Color(hex: 0x17304E)).padding(.horizontal, 9).padding(.vertical, 3).background(Color(hex: 0xFFDF60), in: RoundedRectangle(cornerRadius: 6)) }
                else { Picker("Account", selection: $target) { ForEach(accounts, id: \.self) { Text("LAX / " + $0).tag($0) } }.pickerStyle(.menu) }
                Spacer()
            }
            .font(.subheadline)
        }
        .card(12)
    }

    private func summary(_ state: JSON) -> some View {
        VStack(spacing: 10) {
            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Month total").font(.caption).foregroundColor(Color(hex: 0x4E7098))
                    Text(hours((1...ReportMonth.days(month)).map { total(state, $0) }.reduce(0, +))).font(.title3.weight(.bold)).foregroundColor(Color(hex: 0x153F6D))
                }
                Spacer()
                Button(asTable ? "Show dates" : "Show table") { asTable.toggle() }.buttonStyle(OutlineButton())
            }
            HStack(spacing: 7) {
                ForEach(Self.kinds.indices, id: \.self) { index in
                    VStack(spacing: 3) {
                        Text(Self.kinds[index]).font(.caption.weight(.semibold)).foregroundColor(Color(hex: 0x4E7098))
                        Text(hours(monthTotal(state, index))).font(.subheadline.weight(.bold).monospacedDigit()).foregroundColor(Color(hex: 0x153F6D)).lineLimit(1).minimumScaleFactor(0.7)
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 8).padding(.horizontal, 4)
                    .background(Color.white.opacity(0.75), in: RoundedRectangle(cornerRadius: 9))
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .padding(12)
        .background(Color(hex: 0xEAF3FF), in: RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color(hex: 0xD4E4F9), lineWidth: 1))
    }

    /// In the order of RechargeDraft.categories.
    private static let kinds = ["Reg", "OT", "DT", "Training"]

    /// The month's hours of one kind, for all roles together. Each day lists the four kinds role by role.
    private func monthTotal(_ state: JSON, _ kind: Int) -> Double {
        var sum = 0.0
        for day in 1...ReportMonth.days(month) {
            for (index, value) in state.totals["\(day)"].list.enumerated() where index % 4 == kind { sum += RechargeMonthTable.number(value) }
        }
        return sum
    }

    private func dates(_ state: JSON) -> some View {
        LazyVStack(spacing: 7) {
            ForEach(1...ReportMonth.days(month), id: \.self) { day in
                let count = state.entries.list.filter { $0.day.int == day }.count, flights = RechargeMonthTable.flights(state, day)
                Button { open(day) } label: {
                    HStack(spacing: 10) {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(RechargeMonthTable.date(month, day)).font(.subheadline.weight(.bold)).foregroundColor(Color(hex: 0x244B76))
                            Text(flights.isEmpty && count == 0 ? "No charge" : [flights, count == 0 ? "" : "\(count) charge\(count == 1 ? "" : "s")"].filter { !$0.isEmpty }.joined(separator: " · ")).font(.caption).foregroundColor(Color(hex: 0x53769B)).multilineTextAlignment(.leading)
                        }
                        Spacer(minLength: 4)
                        Text(hours(total(state, day))).font(.subheadline.weight(.semibold).monospacedDigit()).foregroundColor(Color(hex: 0x244B76))
                        Image(systemName: "chevron.right").font(.footnote).foregroundColor(Color(hex: 0x6D95BF))
                    }
                    .padding(.horizontal, 12).frame(minHeight: 54)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 10))
                    .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Color(hex: 0xD5E4F6), lineWidth: 1))
                    .contentShape(Rectangle())
                }
                .contextMenu { Button("Edit flight numbers") { ask(.day(day), flights) } }
            }
        }
    }

    private func open(_ day: Int) { editing = Charge(day: day, entry: state?.entries.list.first { $0.day.int == day } ?? JSON()) }
    private func total(_ state: JSON, _ day: Int) -> Double { state.totals["\(day)"].list.map(RechargeMonthTable.number).reduce(0, +) }

    private var today: Int { month == String(AccountStatistics.today.prefix(7)) ? Int(AccountStatistics.today.suffix(2)) ?? 1 : 1 }
    private var question: String {
        switch naming {
        case .day(let day): return "Flights on day \(day)"
        case .role: return "Role heading"
        default: return "Flight numbers"
        }
    }
    private func isRole(_ item: Naming) -> Bool { if case .role = item { return true } else { return false } }
    private func ask(_ item: Naming, _ text: String) { name = text; naming = item }
    private func hours(_ value: Double) -> String { value.formatted(.number.precision(.fractionLength(0...2))) + " h" }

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

/// The month as one table, as on the website's computer page: dates, flight numbers and the hours by role.
struct RechargeMonthTable: View {
    var state: JSON
    var month: String
    var open: (Int) -> Void
    var flights: (Int, String) -> Void
    var role: (Int, String) -> Void

    private static let row: CGFloat = 40
    private static let hours: CGFloat = 66
    static func number(_ value: JSON) -> Double { (value.raw as? NSNumber)?.doubleValue ?? 0 }

    static func date(_ month: String, _ day: Int) -> String {
        guard let date = try? Date(month + String(format: "-%02dT12:00:00Z", day), strategy: .iso8601) else { return "\(day)" }
        var style = Date.FormatStyle(locale: Locale(identifier: "en_US")).weekday(.abbreviated).month(.abbreviated).day()
        style.timeZone = TimeZone(identifier: "UTC") ?? .current
        return date.formatted(style)
    }

    static func flights(_ state: JSON, _ day: Int) -> String {
        if state.dayFlights["\(day)"].exists { return state.dayFlights["\(day)"].text }
        let named = state.entries.list.filter { $0.day.int == day }.map(\.flight.text).filter { !$0.isEmpty }
        return named.isEmpty ? state.defaultFlight.text : named.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }.joined(separator: " / ")
    }

    private var locked: Bool { state.scope.station.text == "LAX" && state.scope.account.text == "SQ" }

    var body: some View {
        let days = Array(1...ReportMonth.days(month)), roles = state.roles.list, labels = state.roleLabels.list
        HStack(alignment: .top, spacing: 0) {
            VStack(spacing: 0) {
                box("Date", 56, Color(hex: 0xEDF3FF), height: Self.row * 2, bold: true)
                ForEach(days, id: \.self) { day in Button { open(day) } label: { box("\(day)", 56, Color(hex: 0xF7FAFE), bold: true) }.accessibilityLabel(Self.date(month, day)) }
                box("TOTAL", 56, Color(hex: 0xEDF3FF), bold: true)
            }
            ScrollView(.horizontal, showsIndicators: true) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 0) {
                        box("Flt #s", 130, Color(hex: 0xEDF3FF), height: Self.row * 2, bold: true)
                        ForEach(roles.indices, id: \.self) { index in
                            let label = JSON.first(labels.indices.contains(index) ? labels[index] : JSON(), roles[index])
                            VStack(spacing: 0) {
                                Button { role(index, label) } label: { box(label, Self.hours * 4, color(index), bold: true, icon: !locked) }.allowsHitTesting(!locked).accessibilityHint(locked ? "" : "Changes the heading")
                                HStack(spacing: 0) { ForEach(RechargeDraft.categories, id: \.self) { box($0, Self.hours, color(index), bold: true) } }
                            }
                        }
                    }
                    ForEach(days, id: \.self) { day in
                        let named = Self.flights(state, day), values = state.totals["\(day)"].list.map(Self.number)
                        HStack(spacing: 0) {
                            Button { flights(day, named) } label: { box(named, 130, .white) }.accessibilityLabel("Flight numbers, " + Self.date(month, day)).accessibilityValue(named)
                            Button { open(day) } label: { HStack(spacing: 0) { ForEach(0..<roles.count * 4, id: \.self) { box(text(values.indices.contains($0) ? values[$0] : 0), Self.hours, .white) } } }
                        }
                    }
                    HStack(spacing: 0) {
                        box("", 130, Color(hex: 0xEDF3FF))
                        ForEach(0..<roles.count * 4, id: \.self) { index in
                            box(total(days, index), Self.hours, color(index / 4), bold: true)
                        }
                    }
                }
            }
        }
        .buttonStyle(.plain)
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 12))
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(Color(hex: 0xC6D6EC), lineWidth: 1))
    }

    private func total(_ days: [Int], _ index: Int) -> String {
        let hours: [Double] = days.map { day in
            let values = state.totals["\(day)"].list
            return values.indices.contains(index) ? Self.number(values[index]) : 0
        }
        return String(format: "%.2f", hours.reduce(0, +))
    }
    private func text(_ value: Double) -> String { value == 0 ? "" : String(format: "%.2f", value) }
    private func color(_ index: Int) -> Color {
        let colors: [UInt32] = locked ? [0xFFFF00, 0xCCFFFF, 0xFFC000, 0xCCFFCC] : [0xBFBFBF, 0xCCFFFF, 0xCCFFCC]
        return Color(hex: colors[index % colors.count])
    }

    private func box(_ text: String, _ width: CGFloat, _ fill: Color, height: CGFloat = Self.row, bold: Bool = false, icon: Bool = false) -> some View {
        HStack(spacing: 4) {
            Text(text).font(.system(size: 13, weight: bold ? .semibold : .regular).monospacedDigit()).lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.center)
            if icon { Image(systemName: "pencil").font(.caption2) }
        }
        .foregroundColor(Color(hex: 0x17304E))
        .padding(.horizontal, 3)
        .frame(width: width, height: height)
        .background(fill)
        .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xA4B2C2).opacity(0.6)).frame(width: 0.7) }
        .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xA4B2C2).opacity(0.6)).frame(height: 0.7) }
        .contentShape(Rectangle())
    }
}

/// Daily Log – Rechargeable Hours: flights, reason and the hours table, as on the website.
struct DailyLog: View {
    @Environment(\.dismiss) private var dismiss
    var state: JSON
    var path: String
    var query: String
    var saved: () async -> Void
    @State private var draft: RechargeDraft
    /// The log as it was opened, to know whether something changed.
    @State private var opened: RechargeDraft
    @State private var leaving = false
    @State private var other: JSON?
    @State private var deleting = false
    @State private var busy = false
    @State private var problem = ""
    @State private var document: URL?
    @State private var legs: Int
    @FocusState private var spot: Spot?

    /// A cell of the hours table. Column -1 is the name, `remarks` the last one.
    struct Spot: Hashable { var row: Int; var column: Int }
    private static let hours: CGFloat = 66
    private static let row: CGFloat = 46

    init(state: JSON, path: String, query: String, entry: JSON, day: Int, saved: @escaping () async -> Void) {
        (self.state, self.path, self.query, self.saved) = (state, path, query, saved)
        let draft = Self.ready(state, entry, day)
        _draft = State(initialValue: draft)
        _opened = State(initialValue: draft)
        _legs = State(initialValue: Self.used(draft))
    }

    /// Always with one line to type in, as on the website.
    private static func ready(_ state: JSON, _ entry: JSON, _ day: Int) -> RechargeDraft {
        var draft = RechargeDraft(state: state, day: day, entry: entry)
        if draft.people.isEmpty { _ = draft.addPerson() }
        return draft
    }
    private static func used(_ draft: RechargeDraft) -> Int { (RechargeDraft.legs.lastIndex { names in names.contains { draft.fields[$0]?.isEmpty == false } } ?? 0) + 1 }

    private var changed: Bool { draft != opened }
    private var remarks: Int { draft.roles.count * 4 }
    private func roleLabel(_ index: Int) -> String { state.roleLabels.list.indices.contains(index) ? state.roleLabels.list[index].text : draft.roles[index] }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                if !problem.isEmpty { Notice(text: problem, error: true) }
                meta
                ForEach(0..<legs, id: \.self) { flight($0) }
                if legs < 4 { add("Add flight") { legs += 1 } }
                reason
                Text("Hours · " + String(format: "%.2f h", draft.total)).font(.headline).foregroundColor(.navy)
                table
                add("Add person") { if let row = draft.addPerson() { spot = Spot(row: row, column: -1) } else { problem = "This daily log is full. Add another charge for the same date." } }
                if draft.monthly { allocations }
                if !draft.id.isEmpty { Button("Delete charge", role: .destructive) { deleting = true }.frame(maxWidth: .infinity, minHeight: 44) }
            }
            .padding(.horizontal, 12).padding(.vertical, 10)
        }
        .background(PageBackground())
        .buttonStyle(.borderless)
        .disabled(busy)
        .navigationTitle(draft.id.isEmpty ? "Daily Log" : "Edit charge").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Close") { if changed { leaving = true } else { dismiss() } } }
            ToolbarItemGroup(placement: .confirmationAction) {
                if busy { ProgressView() } else {
                    Button { Task { await run(printPage) } } label: { Image(systemName: "printer") }.accessibilityLabel("Print for signature")
                    Button("Save") { Task { await run(save) } }.fontWeight(.semibold)
                }
            }
            ToolbarItemGroup(placement: .keyboard) {
                if spot != nil {
                    Button { step(-1) } label: { Image(systemName: "chevron.left") }.accessibilityLabel("Previous cell")
                    Button { step(1) } label: { Image(systemName: "chevron.right") }.accessibilityLabel("Next cell")
                    Button { below() } label: { Image(systemName: "chevron.down") }.accessibilityLabel("Cell below")
                }
                Spacer()
                Button("Done") { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }
            }
        }
        .onChange(of: draft.monthly) { on in if on { draft.day = ReportMonth.days(draft.month) } }
        .confirmationDialog("Discard unsaved charge changes?", isPresented: $leaving, titleVisibility: .visible) { Button("Discard", role: .destructive) { if let other { show(other) } else { dismiss() } } }
        .onChange(of: leaving) { asking in if !asking { Task { other = nil } } }
        .confirmationDialog("Delete this charge and update WWH?", isPresented: $deleting, titleVisibility: .visible) { Button("Delete charge", role: .destructive) { Task { await run(remove) } } }
        .quickLookPreview($document)
    }

    // MARK: Flights and reason

    private var meta: some View {
        let same: [JSON] = draft.id.isEmpty ? [] : state.entries.list.filter { $0.day.int == opened.day }
        return VStack(alignment: .leading, spacing: 10) {
            Text("Account / Location: \(state.scope.account.text) · \(state.scope.station.text)").font(.subheadline.weight(.bold)).foregroundColor(.navy)
            LabeledContent("Date") { Picker("Date", selection: $draft.day) { ForEach(1...ReportMonth.days(draft.month), id: \.self) { Text(RechargeMonthTable.date(draft.month, $0)).tag($0) } }.labelsHidden() }.disabled(draft.monthly)
            if same.count > 1 {
                LabeledContent("Charge") {
                    Picker("Charge for this date", selection: Binding(get: { draft.id }, set: { choose($0, same) })) {
                        ForEach(same.indices, id: \.self) { index in Text("Charge \(index + 1) · \(same[index].flight.text)").tag(same[index].id) }
                    }.labelsHidden()
                }
            }
            Toggle(isOn: $draft.monthly) { Text("Monthly charge: show on last day and allocate across WWH periods").font(.footnote) }
        }
        .foregroundColor(.navy).card(14)
    }

    private func choose(_ id: String, _ entries: [JSON]) {
        guard id != draft.id, let next = entries.first(where: { $0.id == id }) else { return }
        if changed { other = next; leaving = true } else { show(next) }
    }

    private func show(_ entry: JSON) {
        let next = Self.ready(state, entry, entry.day.int)
        (draft, opened, legs, problem) = (next, next, Self.used(next), "")
    }

    private func flight(_ leg: Int) -> some View {
        let names = RechargeDraft.legs[leg]
        return VStack(alignment: .leading, spacing: 9) {
            Text("Flight \(leg + 1)").font(.subheadline.weight(.bold)).foregroundColor(Color(hex: 0x284E79))
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 10), count: 3), spacing: 9) {
                ForEach(names.indices, id: \.self) { index in
                    VStack(alignment: .leading, spacing: 4) {
                        Text(RechargeDraft.legLabels[index]).font(.caption).foregroundColor(Color(hex: 0x3A6087))
                        TextField("", text: field(names[index])).font(.subheadline).autocorrectionDisabled().textInputAutocapitalization(.characters)
                            .keyboardType([1, 2, 4, 5].contains(index) ? .numbersAndPunctuation : .default)
                            .padding(.horizontal, 8).frame(minHeight: 40).modifier(LogBox()).accessibilityLabel("Flight \(leg + 1), " + RechargeDraft.legLabels[index])
                    }
                }
            }
        }
        .padding(11)
        .background(Color(hex: 0xF4F8FF), in: RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Color(hex: 0xD5E3F5), lineWidth: 1))
    }

    private var reason: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text("Reason for Delay / Recharge").font(.subheadline.weight(.bold)).foregroundColor(Color(hex: 0x284E79))
            TextField("", text: $draft.reason, axis: .vertical).font(.subheadline).lineLimit(3...10).padding(9).modifier(LogBox()).accessibilityLabel("Reason for Delay / Recharge")
            Text("STA and STD fill other dates as defaults. Later edits apply only to this date.").font(.caption).foregroundColor(.muted)
        }
    }

    private func add(_ title: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Label(title, systemImage: "plus").font(.subheadline.weight(.semibold)).foregroundColor(Color(hex: 0x265D96)).padding(.horizontal, 14).frame(minHeight: 40).background(Color(hex: 0xEDF5FF), in: RoundedRectangle(cornerRadius: 9)).overlay(RoundedRectangle(cornerRadius: 9).strokeBorder(Color(hex: 0xB9D4F0), lineWidth: 1)) }
    }

    // MARK: Hours

    /// Names stay in view while the hours move sideways.
    private var table: some View {
        HStack(alignment: .top, spacing: 0) {
            VStack(spacing: 0) {
                head("Name", 122, 0xEDF3FF, Self.row * 1.5)
                ForEach($draft.people) { $person in
                    entry($person.name, 122, Spot(row: person.id, column: -1), "Name", .leading)
                        .contextMenu { Button("Remove person", role: .destructive) { draft.people.removeAll { $0.id == person.id } } }
                }
                head("TOTAL", 122, 0xEDF3FF, Self.row)
            }
            .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xA4B2C2)).frame(width: 1) }
            ScrollView(.horizontal, showsIndicators: true) {
                VStack(alignment: .leading, spacing: 0) {
                    HStack(spacing: 0) {
                        ForEach(draft.roles.indices, id: \.self) { role in
                            VStack(spacing: 0) {
                                head(roleLabel(role), Self.hours * 4, tint(role), Self.row * 0.75)
                                HStack(spacing: 0) { ForEach(RechargeDraft.categories, id: \.self) { head($0, Self.hours, tint(role), Self.row * 0.75) } }
                            }
                        }
                        head("Remarks", 190, 0xEDF3FF, Self.row * 1.5)
                    }
                    ForEach($draft.people) { $person in
                        HStack(spacing: 0) {
                            ForEach(0..<remarks, id: \.self) { index in
                                entry(typed($person, index), Self.hours, Spot(row: person.id, column: index), "\(roleLabel(index / 4)) \(RechargeDraft.categories[index % 4])", .center)
                            }
                            entry($person.remark, 190, Spot(row: person.id, column: remarks), "Remarks", .leading)
                        }
                    }
                    HStack(spacing: 0) {
                        ForEach(0..<remarks, id: \.self) { index in head(total(index), Self.hours, tint(index / 4), Self.row) }
                        head("", 190, 0xEDF3FF, Self.row)
                    }
                }
            }
        }
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 10))
        .overlay(RoundedRectangle(cornerRadius: 10).strokeBorder(Color(hex: 0xA4B2C2), lineWidth: 1))
    }

    private func typed(_ person: Binding<RechargeDraft.Person>, _ index: Int) -> Binding<String> {
        Binding(get: { person.wrappedValue.hours[index] ?? "" }, set: { person.wrappedValue.hours[index] = $0.isEmpty ? nil : $0 })
    }

    private func total(_ index: Int) -> String {
        let hours: [Double] = draft.people.map { person in RechargeDraft.number(person.hours[index] ?? "") ?? 0 }
        return String(format: "%.2f", hours.reduce(0, +))
    }

    private func tint(_ role: Int) -> UInt32 {
        let colors: [UInt32] = state.scope.station.text == "LAX" && state.scope.account.text == "SQ" ? [0xFFFF00, 0xCCFFFF, 0xFFC000, 0xCCFFCC] : [0xBFBFBF, 0xCCFFFF, 0xCCFFCC]
        return colors[role % colors.count]
    }

    private func head(_ text: String, _ width: CGFloat, _ fill: UInt32, _ height: CGFloat) -> some View {
        Text(text).font(.system(size: 12, weight: .semibold).monospacedDigit()).foregroundColor(Color(hex: 0x17304E)).lineLimit(2).minimumScaleFactor(0.8).multilineTextAlignment(.center)
            .padding(.horizontal, 3).frame(width: width, height: height).background(Color(hex: fill))
            .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xA4B2C2).opacity(0.6)).frame(width: 0.7) }
            .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xA4B2C2).opacity(0.6)).frame(height: 0.7) }
    }

    private func entry(_ text: Binding<String>, _ width: CGFloat, _ cell: Spot, _ label: String, _ alignment: TextAlignment) -> some View {
        let hours = (0..<remarks).contains(cell.column)
        return TextField("", text: text).font(.system(size: 14)).multilineTextAlignment(alignment).foregroundColor(Color(hex: 0x111111))
            .keyboardType(hours ? .decimalPad : .default).autocorrectionDisabled()
            .focused($spot, equals: cell).submitLabel(.next).onSubmit { step(1) }
            .padding(.horizontal, 5).frame(width: width, height: Self.row)
            .background(spot == cell ? Color(hex: 0xF1F7FF) : .white)
            .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xA4B2C2).opacity(0.6)).frame(width: 0.7) }
            .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xA4B2C2).opacity(0.6)).frame(height: 0.7) }
            .overlay { if spot == cell { Rectangle().strokeBorder(Color(hex: 0x458DE9), lineWidth: 2) } }
            .accessibilityLabel(label)
    }

    private func step(_ by: Int) {
        guard let spot, let person = draft.people.firstIndex(where: { $0.id == spot.row }) else { return }
        let width = remarks + 2, next = person * width + spot.column + 1 + by
        guard next >= 0, next < draft.people.count * width else { return }
        self.spot = Spot(row: draft.people[next / width].id, column: next % width - 1)
    }

    private func below() {
        guard let spot, let person = draft.people.firstIndex(where: { $0.id == spot.row }), person + 1 < draft.people.count else { return }
        self.spot = Spot(row: draft.people[person + 1].id, column: spot.column)
    }

    private var allocations: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("WWH period allocations (raw hours)").font(.subheadline.weight(.bold)).foregroundColor(.navy)
            Text("Distribute the charged hours across the WWH periods. The allocated total must match each category's charge total.").font(.footnote).foregroundColor(.muted)
            ForEach(0..<4, id: \.self) { category in
                let given = draft.allocated(category), charged = draft.charged(category)
                Text(RechargeDraft.categories[category] + String(format: ": %.2f / %.2f hours allocated", given, charged)).font(.footnote.weight(.semibold)).foregroundColor(abs(given - charged) < 0.005 ? .good : .bad)
                ForEach(Array(state.periods.list.enumerated()), id: \.offset) { index, period in
                    LabeledContent(period.label.text) { TextField("0", text: $draft.allocations[category][index]).keyboardType(.decimalPad).multilineTextAlignment(.trailing).padding(.horizontal, 8).frame(width: 100, height: 38).modifier(LogBox()) }.font(.subheadline)
                }
            }
        }
        .card(14)
    }

    private func field(_ name: String) -> Binding<String> { Binding(get: { draft.fields[name] ?? "" }, set: { draft.fields[name] = $0 }) }

    // MARK: Saving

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

private struct LogBox: ViewModifier {
    func body(content: Content) -> some View {
        content.background(Color.white, in: RoundedRectangle(cornerRadius: 7)).overlay(RoundedRectangle(cornerRadius: 7).strokeBorder(Color(hex: 0xC3D5EC), lineWidth: 1))
    }
}
