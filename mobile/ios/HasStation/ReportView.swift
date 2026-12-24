import SwiftUI
import QuickLook

enum ReportKind: String, CaseIterable, Hashable {
    case da, wwh, rechargeable, terrific, investigation, cos, paf, discussion

    var title: String {
        switch self {
        case .da: return "Daily Flight Activity"
        case .wwh: return "Weekly Worked Hours"
        case .rechargeable: return "Rechargeable Hours"
        case .terrific: return "Terrific Ten"
        case .investigation: return "Incident Investigation"
        case .cos: return "Change of Status"
        case .paf: return "Progressive Action"
        case .discussion: return "Record of Discussion"
        }
    }
    var short: String {
        switch self {
        case .da: return "DA"
        case .wwh: return "WWH"
        case .rechargeable: return "RECHARGE"
        case .cos: return "COS"
        case .paf: return "PAF"
        default: return ""
        }
    }
    var icon: String {
        switch self {
        case .da: return "airplane"
        case .wwh: return "clock"
        case .rechargeable: return "dollarsign.circle"
        case .terrific: return "star"
        case .investigation: return "exclamationmark.shield"
        case .cos: return "arrow.left.arrow.right"
        case .paf: return "doc.text"
        case .discussion: return "bubble.left.and.bubble.right"
        }
    }
    /// The website's menu.
    static let groups: [(title: String, kinds: [ReportKind])] = [("Weekly & Monthly", [.da, .wwh, .rechargeable]), ("General", [.terrific]), ("Safety", [.investigation]), ("HR", [.cos, .paf, .discussion])]
}

struct ReportView: View {
    @EnvironmentObject private var session: Session
    @State private var context: JSON?
    @State private var problem = ""

    var body: some View {
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            if let context {
                let groups = shownGroups(context)
                if groups.isEmpty { Text("Report access is unavailable for this account.").foregroundColor(.muted) }
                ForEach(groups, id: \.title) { group in
                    Section(group.title) {
                        ForEach(group.kinds, id: \.self) { kind in
                            NavigationLink { ReportPage(kind: kind, context: context) } label: {
                                Label { HStack { Text(kind.title); Spacer(); Text(kind.short).font(.caption.bold()).foregroundColor(.muted) } } icon: { Image(systemName: kind.icon) }
                            }
                        }
                    }
                }
                if context.canDashboard.bool, session.previewRole?.report("dashboard", session.workspace) != false {
                    Section { NavigationLink { ReportStatisticsView() } label: { Label("Hours statistics", systemImage: "chart.bar.xaxis") } }
                }
            }
        }
        .wavePage()
        .overlay { if context == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle("Report")
        .toolbar { WorkspaceMenu() }
        .refreshable { await load() }
        .task(id: session.workspace) { context = nil; await load() }
    }

    private func shownGroups(_ context: JSON) -> [(title: String, kinds: [ReportKind])] {
        var shown: [(title: String, kinds: [ReportKind])] = []
        for group in ReportKind.groups {
            let kinds = group.kinds.filter { allowed($0, context) }
            if !kinds.isEmpty { shown.append((title: group.title, kinds: kinds)) }
        }
        return shown
    }

    private func allowed(_ kind: ReportKind, _ context: JSON) -> Bool { context.permissions[kind.rawValue].bool && session.previewRole?.report(kind == .rechargeable ? "recharge" : kind.rawValue, session.workspace) != false }

    private func load() async {
        do { context = try await API.shared.load("/has-report-api/context"); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

struct ReportPage: View {
    var kind: ReportKind
    var context: JSON

    var body: some View {
        switch kind {
        case .da: DailyActivityView(parts: context.daParts.list.map(\.text))
        case .wwh: WorkedHoursView()
        case .rechargeable: RechargeView()
        case .terrific: TerrificView()
        default: WordFormView(kind: kind)
        }
    }
}

struct ReportMonthBar: View {
    @Binding var month: String
    var disabled = false

    var body: some View {
        HStack {
            Button { month = ReportMonth.step(month, -1) } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44) }.disabled(month <= "2026-01").accessibilityLabel("Previous month")
            Spacer()
            Text(ReportMonth.title(month)).font(.headline).foregroundColor(.navy)
            Spacer()
            Button { month = ReportMonth.step(month, 1) } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44) }.accessibilityLabel("Next month")
        }
        .buttonStyle(.borderless).disabled(disabled)
    }
}

// MARK: - The parts every monthly sheet shares

struct CellField: Identifiable, Hashable { var label: String; var address: String; var id: String { address } }
struct CellGroup: Identifiable { var title: String; var fields: [CellField]; var id: String { title } }
struct CellFormContent: Identifiable {
    var title: String
    var groups: [CellGroup]
    /// Suggested texts for empty cells, saved only together with another change.
    var defaults: [String: String] = [:]
    /// Employees to choose from: name and email cell.
    var people: [JSON] = []
    var person: (name: String, email: String)?
    var id: String { title + (groups.first?.fields.first?.address ?? "") }
}

/// Edits some cells of a sheet. Nothing is sent until Save.
struct CellForm: View {
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var store: ReportStore
    var content: CellFormContent
    @State private var start = JSON()
    @State private var opened: [String: String] = [:]
    @State private var typed: [String: String] = [:]
    @State private var problem = ""
    @State private var saving = false
    @State private var leaving = false
    @State private var choosing = false

    private var changed: Bool { typed != opened }

    var body: some View {
        Form {
            if !problem.isEmpty { Notice(text: problem, error: true) }
            ForEach(content.groups) { group in
                Section(group.title) { ForEach(group.fields) { row($0) } }
            }
        }
        .wavePage()
        .disabled(saving)
        .navigationTitle(content.title).navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { if changed { leaving = true } else { dismiss() } } }
            ToolbarItem(placement: .confirmationAction) { if saving { ProgressView() } else { Button("Save") { Task { await save() } }.disabled(!changed) } }
        }
        .interactiveDismissDisabled(changed)
        .confirmationDialog("Discard your changes?", isPresented: $leaving, titleVisibility: .visible) { Button("Discard", role: .destructive) { dismiss() } }
        .sheet(isPresented: $choosing) {
            NavigationStack {
                NamePicker(people: content.people) { person in
                    guard let cells = content.person else { return }
                    typed[cells.name] = person.name.text
                    if !person.email.text.isEmpty { typed[cells.email] = person.email.text }
                }
            }
        }
        .onAppear(perform: prepare)
        .onDisappear { store.editing = false }
    }

    @ViewBuilder private func row(_ field: CellField) -> some View {
        let cell = start.cells[field.address]
        if !cell.exists { EmptyView() }
        else if !cell.editable.bool { LabeledContent(field.label, value: ReportCell.shown(start, field.address)) }
        else if !cell.choices.list.isEmpty {
            let options = cell.choices.list.map(\.text), current = typed[field.address] ?? ""
            Picker(field.label, selection: text(field)) {
                Text("Choose").tag("")
                ForEach(options + (current.isEmpty || options.contains(current) ? [] : [current]), id: \.self) { Text($0).tag($0) }
            }
        } else if cell.multiline.bool || field.label.count > 24 {
            VStack(alignment: .leading, spacing: 6) {
                Text(field.label).font(.footnote).foregroundColor(.muted)
                TextField(field.label, text: text(field), axis: .vertical).lineLimit(1...8)
            }
        } else {
            LabeledContent(field.label) {
                HStack {
                    TextField(cell.type.text == "time" ? "HH:MM" : "", text: text(field)).multilineTextAlignment(.trailing).foregroundColor(.navy)
                        .keyboardType(cell.type.text == "time" || cell.formulaAllowed.bool ? .numbersAndPunctuation : .default)
                        .autocorrectionDisabled().accessibilityLabel(field.label)
                    if field.address == content.person?.name, !content.people.isEmpty { Button { choosing = true } label: { Image(systemName: "person.crop.circle.badge.plus") }.buttonStyle(.borderless).accessibilityLabel("Choose employee") }
                }
            }
        }
    }

    private func text(_ field: CellField) -> Binding<String> {
        let limit = start.cells[field.address].maxLength.int
        return Binding(get: { typed[field.address] ?? "" }, set: { typed[field.address] = limit > 0 ? String($0.prefix(limit)) : $0 })
    }

    private func prepare() {
        guard !start.exists, let sheet = store.sheet else { return }
        store.editing = true
        start = sheet
        for field in content.groups.flatMap(\.fields) where sheet.cells[field.address].editable.bool {
            let saved = ReportCell.editing(sheet.cells[field.address])
            opened[field.address] = saved.isEmpty ? content.defaults[field.address] ?? "" : saved
        }
        typed = opened
    }

    private func save() async {
        saving = true
        defer { saving = false }
        problem = ""
        var values: [String: Any] = [:]
        for (address, entry) in typed where entry != ReportCell.editing(start.cells[address]) { values[address] = ReportCell.entered(entry, start.cells[address]) }
        do {
            if !values.isEmpty { try await store.save(values, from: start) }
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

struct NamePicker: View {
    @Environment(\.dismiss) private var dismiss
    var people: [JSON]
    var choose: (JSON) -> Void
    @State private var query = ""

    var body: some View {
        let shown = people.filter { query.isEmpty || JSON.joined($0.name, $0.email, by: " ").localizedCaseInsensitiveContains(query) }
        List(Array(shown.enumerated()), id: \.offset) { _, person in
            Button { choose(person); dismiss() } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(person.name.text).foregroundColor(.navy)
                    if !person.email.text.isEmpty { Text(person.email.text).font(.footnote).foregroundColor(.muted) }
                }
            }
        }
        .wavePage()
        .searchable(text: $query, prompt: "Search employee")
        .navigationTitle("Employee").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
    }
}

/// Month, messages, live updates, download and the open form: the frame around each sheet.
private struct SheetFrame<Content: View, Actions: View>: View {
    @ObservedObject var store: ReportStore
    @EnvironmentObject private var session: Session
    var title: String
    @Binding var form: CellFormContent?
    var parts: [String] = []
    @ViewBuilder var content: (JSON) -> Content
    @ViewBuilder var actions: () -> Actions
    @State private var document: URL?
    @State private var downloading = false

    var body: some View {
        List {
            Section {
                ReportMonthBar(month: $store.month, disabled: store.busy)
                if parts.count > 1 { Picker("Airline", selection: $store.part) { ForEach(parts, id: \.self) { Text($0).tag(String?.some($0)) } }.pickerStyle(.segmented) }
                if !store.problem.isEmpty { LoadProblem(text: store.problem) { Task { await store.load() } } }
            }
            if let sheet = store.sheet {
                content(sheet)
                history(sheet)
            }
        }
        .wavePage()
        .disabled(store.busy)
        .overlay { if store.sheet == nil, store.problem.isEmpty { ProgressView() } }
        .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if store.busy || downloading { ProgressView() }
            Menu {
                Button { Task { await download() } } label: { Label("Download Excel", systemImage: "arrow.down.doc") }.disabled(store.sheet == nil)
                actions()
            } label: { Image(systemName: "ellipsis.circle") }.accessibilityLabel("More")
        }
        .refreshable { await store.load() }
        .task(id: store.key + (session.workspace?.label ?? "")) { await store.open() }
        .sheet(item: $form) { item in NavigationStack { CellForm(store: store, content: item) } }
        .quickLookPreview($document)
    }

    @ViewBuilder private func history(_ sheet: JSON) -> some View {
        let rows = Array(sheet.history.list.suffix(10).reversed())
        if !rows.isEmpty {
            Section {
                DisclosureGroup("Recent changes") {
                    ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(JSON.joined(row.name, row.action, by: " · ") + " · \(row.cells.list.count) cells").font(.subheadline)
                            Text(row.at.pacificTime).font(.footnote).foregroundColor(.muted)
                        }
                    }
                }
            }
        }
    }

    private func download() async {
        downloading = true
        defer { downloading = false }
        do { document = try await store.export() } catch { store.problem = error.localizedDescription }
    }
}

private struct RowLine: View {
    var title: String
    var detail: String = ""
    var warning: String = ""
    var trailing: String = ""

    var body: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(.headline).foregroundColor(.navy)
                if !detail.isEmpty { Text(detail).font(.footnote).foregroundColor(.muted).multilineTextAlignment(.leading) }
                if !warning.isEmpty { Text(warning).font(.footnote).foregroundColor(.amber) }
            }
            Spacer(minLength: 0)
            if !trailing.isEmpty { Text(trailing).font(.subheadline.monospacedDigit()).foregroundColor(.navy) }
            Image(systemName: "chevron.right").font(.footnote).foregroundColor(.muted)
        }
        .contentShape(Rectangle())
    }
}

// MARK: - DA

struct DailyActivityView: View {
    var parts: [String]
    @StateObject private var store: ReportStore
    @State private var form: CellFormContent?
    @State private var removing: JSON?

    init(parts: [String]) {
        self.parts = parts
        _store = StateObject(wrappedValue: ReportStore(kind: "da", part: parts.first))
    }

    private static let columns = ["C", "D", "E", "F", "G", "H", "I", "J", "K", "O", "P"]
    private static let labels = ["C": "Flight No.", "D": "A/C Type", "E": "STA", "F": "ATA", "G": "STD", "H": "ATD", "I": "Airborne", "J": "Delay Time / Code / Reason", "K": "PAX", "O": "Wheelchair arrival", "P": "Wheelchair departure"]

    var body: some View {
        ScrollViewReader { proxy in
            SheetFrame(store: store, title: "Daily Flight Activity", form: $form, parts: parts) { sheet in
                let missing = Dictionary(sheet.completion.rows.list.map { ($0.row.int, $0.missing.list.map(\.label.text)) }, uniquingKeysWith: { first, _ in first })
                totals(sheet, missing)
                ForEach(Array(sheet.days.list.enumerated()), id: \.offset) { _, day in section(sheet, day, missing).id(day.day.int) }
            } actions: {
                if store.month == ReportStore.thisMonth { Button { show(today: proxy) } label: { Label("Go to today", systemImage: "calendar") } }
            }
            .onChange(of: store.sheet?.month.text) { month in if month == ReportStore.thisMonth { show(today: proxy) } }
        }
        .confirmationDialog("Remove the last added row and its contents?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible, presenting: removing) { day in
            Button("Remove", role: .destructive) { Task { await rows(day, -1, confirmed: true) } }
        }
    }

    private func show(today proxy: ScrollViewProxy) { withAnimation { proxy.scrollTo(Int(AccountStatistics.today.suffix(2)) ?? 1, anchor: .top) } }

    private func totals(_ sheet: JSON, _ missing: [Int: [String]]) -> some View {
        let days = sheet.days.list, open = missing.values.filter { !$0.isEmpty }.count
        return Section {
            LabeledContent("Flights", value: whole(days.map { sum(sheet, $0, "L") }))
            LabeledContent("PAX", value: whole(days.map { sum(sheet, $0, "K") }))
            if open > 0 { Label("\(open) flight\(open == 1 ? "" : "s") still need\(open == 1 ? "s" : "") information", systemImage: "exclamationmark.circle").font(.subheadline).foregroundColor(.amber) }
        } footer: { Text("Shared report. Flight times and aircraft come from Flight Configuration.") }
    }

    private func whole(_ values: [Double]) -> String { String(Int(values.reduce(0, +))) }
    private func sum(_ sheet: JSON, _ day: JSON, _ column: String) -> Double { lines(day).map { ReportCell.number(sheet, "\(column)\($0)") }.reduce(0, +) }
    private func lines(_ day: JSON) -> [Int] { Array(day.start.int...max(day.start.int, day.end.int)) }

    private func heading(_ sheet: JSON, _ day: JSON, _ delays: String) -> String {
        var parts = ["\(day.day.int) \(sheet.cells["B\(day.start.int)"].value.text)", "PAX " + whole([sum(sheet, day, "K")]), "Flights " + whole([sum(sheet, day, "L")])]
        if ReportCell.number(sheet, delays) > 0 { parts.append("HAS delays " + ReportCell.shown(sheet, delays)) }
        return parts.joined(separator: " · ")
    }

    private func flightLine(_ sheet: JSON, _ row: Int, _ missing: [String]) -> RowLine {
        let pax = ReportCell.shown(sheet, "K\(row)")
        return RowLine(title: JSON.first(sheet.cells["C\(row)"].value, JSON("Flight")), detail: detail(sheet, row), warning: missing.isEmpty ? "" : "Missing " + missing.joined(separator: ", "), trailing: pax.isEmpty ? "" : pax + " PAX")
    }

    private func section(_ sheet: JSON, _ day: JSON, _ missing: [Int: [String]]) -> some View {
        let used = lines(day).filter { ReportCell.hasData(sheet, $0, Self.columns) }
        let delays = "M\(day.start.int)"
        return Section {
            ForEach(used, id: \.self) { row in
                Button { form = flight(sheet, row) } label: { flightLine(sheet, row, missing[row] ?? []) }
            }
            HStack {
                Button { Task { await add(day) } } label: { Label("Add flight", systemImage: "plus") }
                Spacer()
                Menu {
                    if sheet.cells[delays].editable.bool { Button("HAS delays") { form = CellFormContent(title: "Day \(day.day.int)", groups: [CellGroup(title: "", fields: [CellField(label: "HAS delays", address: delays)])]) } }
                    Button("Add empty row") { Task { await rows(day, 1) } }
                    if sheet.extraRows["\(day.day.int)"].int > 0 {
                        Button("Remove last row", role: .destructive) { if ReportCell.hasData(sheet, day.end.int, Self.columns) { removing = day } else { Task { await rows(day, -1) } } }
                    }
                } label: { Image(systemName: "ellipsis").frame(width: 44, height: 30) }.accessibilityLabel("More for day \(day.day.int)")
            }
            .font(.subheadline)
        } header: {
            Text(heading(sheet, day, delays))
        }
        .buttonStyle(.borderless)
    }

    private func detail(_ sheet: JSON, _ row: Int) -> String {
        ["D", "E", "F", "G", "H", "I", "J"].compactMap { column in
            let value = ReportCell.shown(sheet, "\(column)\(row)")
            return value.isEmpty ? nil : ["D", "J"].contains(column) ? value : (Self.labels[column] ?? "") + " " + value
        }.joined(separator: " · ")
    }

    private func flight(_ sheet: JSON, _ row: Int) -> CellFormContent {
        let fields = Self.columns.filter { sheet.cells["\($0)\(row)"].exists }.map { CellField(label: Self.labels[$0] ?? $0, address: "\($0)\(row)") }
        let day = sheet.days.list.first { ($0.start.int...max($0.start.int, $0.end.int)).contains(row) }
        return CellFormContent(title: JSON.first(sheet.cells["C\(row)"].value, JSON("New flight")), groups: [CellGroup(title: "\(ReportMonth.title(store.month)) · Day \(day?.day.int ?? 1)", fields: fields)])
    }

    private func free(_ sheet: JSON, _ day: JSON) -> Int? { (day.start.int...max(day.start.int, day.end.int)).first { !ReportCell.hasData(sheet, $0, Self.columns) } }

    private func add(_ day: JSON) async {
        guard let sheet = store.sheet else { return }
        if free(sheet, day) == nil { await rows(day, 1) }
        guard let latest = store.sheet, let block = latest.days.list.first(where: { $0.day.int == day.day.int }), let row = free(latest, block) else { return }
        form = flight(latest, row)
    }

    private func rows(_ day: JSON, _ delta: Int, confirmed: Bool = false) async {
        do { try await store.changeRows(delta, day: day.day.int, confirmed: confirmed) } catch { store.problem = error.localizedDescription }
    }
}

// MARK: - WWH

struct WorkedHoursView: View {
    @StateObject private var store = ReportStore(kind: "wwh")
    @State private var form: CellFormContent?
    @State private var reading = false

    private static let week: [(String, [(String, String)])] = [
        ("Contracted hours", [("C", "Per flight / daily"), ("D", "For the week")]),
        ("Actual AE hours", [("F", "REG"), ("G", "OT"), ("H", "DT"), ("I", "Training"), ("E", "Total")]),
        ("Rebillable hours", [("K", "REG"), ("L", "OT"), ("M", "DT"), ("N", "Training"), ("J", "Total")]),
        ("Result", [("O", "Total over / under")]),
        ("Flights and delays", [("T", "Hallmark delays"), ("U", "Length of delays"), ("V", "Rebillable delays"), ("W", "Non-rebill. cancellations"), ("X", "Rebillable cancellations"), ("Y", "Planned flights"), ("Z", "Actual flights"), ("AA", "PAX")])
    ]

    var body: some View {
        SheetFrame(store: store, title: "Weekly Worked Hours", form: $form) { sheet in
            Section("Month total") {
                ForEach([("D11", "Contracted hours"), ("E11", "Actual hours"), ("J11", "Rebilled hours"), ("O11", "Over / under"), ("Z11", "Flights"), ("AA11", "PAX")], id: \.0) { address, label in
                    LabeledContent(label) { Text(ReportCell.shown(sheet, address)).foregroundColor(address == "O11" ? tint(sheet, address) : .navy).monospacedDigit() }
                }
            }
            Section("Weeks") {
                ForEach((5...10).filter { !ReportCell.isEmpty(sheet.cells["B\($0)"].value) || ReportCell.number(sheet, "E\($0)") != 0 }, id: \.self) { row in
                    Button { form = week(sheet, row) } label: {
                        RowLine(title: "Week \(row - 4) · " + sheet.cells["B\(row)"].value.text, detail: "Contracted \(ReportCell.shown(sheet, "D\(row)")) · Actual \(ReportCell.shown(sheet, "E\(row)")) · Rebilled \(ReportCell.shown(sheet, "J\(row)"))",
                                warning: comment(sheet, "B\(row + 8)"), trailing: ReportCell.shown(sheet, "O\(row)"))
                    }
                }
            }
            Section("Month notes") { ForEach(notes) { item in Button { form = item } label: { RowLine(title: item.title, detail: summary(sheet, item)) } } }
        } actions: {
            Button { reading = true } label: { Label("Instructions", systemImage: "questionmark.circle") }
        }
        .buttonStyle(.borderless)
        .sheet(isPresented: $reading) { NavigationStack { InstructionsView() } }
    }

    private func tint(_ sheet: JSON, _ address: String) -> Color { ReportCell.number(sheet, address) > 0.005 ? .bad : .good }
    private func comment(_ sheet: JSON, _ address: String) -> String { String(sheet.cells[address].value.text.prefix(80)) }

    private func week(_ sheet: JSON, _ row: Int) -> CellFormContent {
        let groups = Self.week.map { group in CellGroup(title: group.0, fields: group.1.map { CellField(label: $0.1, address: "\($0.0)\(row)") }) }
        let comments = CellGroup(title: "Comments", fields: [CellField(label: "Comments", address: "B\(row + 8)"), CellField(label: "Training completed and names of trainees", address: "B\(row + 15)")])
        return CellFormContent(title: "Week \(row - 4) · " + sheet.cells["B\(row)"].value.text, groups: groups + [comments])
    }

    private var notes: [CellFormContent] {
        func table(_ rows: ClosedRange<Int>, _ columns: [(String, String)]) -> [CellGroup] { rows.enumerated().map { index, row in CellGroup(title: "Entry \(index + 1)", fields: columns.map { CellField(label: $0.1, address: "\($0.0)\(row)") }) } }
        func comments(_ address: String) -> CellGroup { CellGroup(title: "Comments", fields: [CellField(label: "Comments", address: address)]) }
        return [
            CellFormContent(title: "Flights handled", groups: [comments("A32")]),
            CellFormContent(title: "Delays caused by Hallmark", groups: table(35...37, [("B", "Station"), ("C", "Date"), ("D", "Flight"), ("E", "Duration"), ("F", "Reason"), ("J", "Corrective action")]) + [comments("A39")]),
            CellFormContent(title: "Safety", groups: table(42...46, [("B", "Station"), ("C", "Date"), ("D", "Incident description"), ("F", "Reason"), ("J", "Corrective action")]) + [comments("A48")]),
            CellFormContent(title: "Equipment", groups: [comments("A51")]),
            CellFormContent(title: "Other operational issues", groups: [comments("B54")])
        ]
    }

    private func summary(_ sheet: JSON, _ item: CellFormContent) -> String {
        let text = item.groups.flatMap(\.fields).map { ReportCell.shown(sheet, $0.address) }.filter { !$0.isEmpty }.joined(separator: " · ")
        return text.isEmpty ? "Nothing entered" : String(text.prefix(120))
    }
}

/// The website's own WWH instructions.
private struct InstructionsView: View {
    @Environment(\.dismiss) private var dismiss
    private let blocks: [NoticeBlock] = {
        guard let url = Bundle.main.url(forResource: "has-report", withExtension: "html", subdirectory: "Site"), let page = try? String(contentsOf: url, encoding: .utf8),
              let start = page.range(of: "class=\"report-instructions-content\">"), let end = page.range(of: "</dialog>", range: start.upperBound..<page.endIndex) else { return [] }
        return NoticeBlock.read("<article>" + page[start.upperBound..<end.lowerBound].replacingOccurrences(of: "h3>", with: "h2>") + "</article>")
    }()

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 10) {
                ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
                    Text((try? AttributedString(markdown: block.parts.first ?? "")) ?? AttributedString(block.parts.first ?? "")).font(block.kind == .heading ? .headline : .subheadline).foregroundColor(.navy).padding(.top, block.kind == .heading ? 10 : 0)
                }
            }
            .padding(20)
        }
        .background(PageBackground())
        .navigationTitle("WWH Instructions").navigationBarTitleDisplayMode(.inline)
        .toolbar { Button("Close") { dismiss() } }
    }
}

// MARK: - Terrific Ten

struct TerrificView: View {
    @StateObject private var store = ReportStore(kind: "terrific")
    @State private var form: CellFormContent?
    @State private var clearing = false
    @State private var removing = false

    private static let labels = [("B", "Recipient"), ("C", "Email"), ("A", "Amount ($)"), ("D", "Reason"), ("E", "Issued by"), ("F", "Account"), ("G", "Message")]

    var body: some View {
        SheetFrame(store: store, title: "Terrific Ten", form: $form) { sheet in
            let last = max(3, sheet.rows.int), rows = Array(3...last), used = rows.filter { ReportCell.hasData(sheet, $0, ["A", "B", "C", "D"]) }
            Section {
                ForEach(used, id: \.self) { row in
                    Button { form = card(sheet, row) } label: {
                        RowLine(title: JSON.first(sheet.cells["B\(row)"].value, JSON("Recipient")), detail: JSON.joined(sheet.cells["D\(row)"].value, sheet.cells["C\(row)"].value, by: " · "), trailing: ReportCell.isEmpty(sheet.cells["A\(row)"].value) ? "" : "$" + ReportCell.shown(sheet, "A\(row)"))
                    }
                }
                Button { Task { await add(rows.first { !used.contains($0) }) } } label: { Label("Add recipient", systemImage: "plus") }
            } footer: { Text("\(used.count) of \(rows.count) lines used") }
        } actions: {
            Button { Task { await change { try await store.changeRows(1) } } } label: { Label("Add line", systemImage: "plus") }
            Button { removing = true } label: { Label("Remove last line", systemImage: "minus") }.disabled((store.sheet?.rows.int ?? 3) <= 3)
            Button(role: .destructive) { clearing = true } label: { Label("Clear form", systemImage: "trash") }
        }
        .buttonStyle(.borderless)
        .confirmationDialog("Clear all filled fields for \(ReportMonth.title(store.month))? This also clears the saved values for this account.", isPresented: $clearing, titleVisibility: .visible) { Button("Clear form", role: .destructive) { Task { await change { try await store.clear() } } } }
        .confirmationDialog("Remove the last line and anything in it?", isPresented: $removing, titleVisibility: .visible) { Button("Remove", role: .destructive) { Task { await change { try await store.changeRows(-1, confirmed: true) } } } }
    }

    private func card(_ sheet: JSON, _ row: Int) -> CellFormContent {
        CellFormContent(title: "Line \(row - 2)", groups: [CellGroup(title: "", fields: Self.labels.map { CellField(label: $0.1, address: "\($0.0)\(row)") })],
                        defaults: sheet.cleared.bool ? [:] : ["E\(row)": sheet.defaults.issuedBy.text, "G\(row)": sheet.defaults.message.text], people: sheet.defaults.recipients.list, person: ("B\(row)", "C\(row)"))
    }

    private func add(_ row: Int?) async {
        var target = row
        if target == nil { await change { try await store.changeRows(1) }; target = store.problem.isEmpty ? store.sheet?.rows.int : nil }
        if let target, let sheet = store.sheet { form = card(sheet, target) }
    }

    private func change(_ work: () async throws -> Void) async { do { try await work() } catch { store.problem = error.localizedDescription } }
}
