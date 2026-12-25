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
    /// The pages Workspace shows. General (.terrific), Safety (.investigation) and HR (.cos, .paf, .discussion) work, but are left out for now.
    static let groups: [(title: String, kinds: [ReportKind])] = [("Weekly & Monthly", [.da, .wwh, .rechargeable])]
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
        .searchBox($query, "Search employee")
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

// MARK: - WWH instructions

/// The website's own WWH instructions.
struct InstructionsView: View {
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
