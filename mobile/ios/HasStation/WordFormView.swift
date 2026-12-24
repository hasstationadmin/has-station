import SwiftUI
import QuickLook

/// Incident Investigation, COS, PAF and Record of Discussion: one shared draft for each account, downloaded as the company's Word file.
struct WordFormView: View {
    var kind: ReportKind
    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @State private var form: JSON?
    @State private var texts: [String: String] = [:]
    @State private var checks: Set<String> = []
    @State private var changed = false
    @State private var busy = false
    @State private var problem = ""
    @State private var message = ""
    @State private var clearing = false
    @State private var leaving = false
    @State private var choosing = false
    @State private var picking = false
    @State private var document: URL?

    private var path: String { "/has-report-api/word/" + kind.rawValue }
    private var policies: JSON {
        Bundle.main.url(forResource: "paf-company-policies", withExtension: "js", subdirectory: "Site").flatMap { try? Data(contentsOf: $0) }.map(WordForm.policies) ?? JSON()
    }

    var body: some View {
        Form {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { if form == nil { await load() } else { problem = "" } } } }
            if let form {
                Section { Text(message).font(.footnote).foregroundColor(.muted) }
                ForEach(WordForm.parts(form)) { part in Section(part.title) { ForEach(part.fields, id: \.key.text) { row(form, $0) } } }
                if kind == .paf || kind == .discussion { Text("Signatures are completed on the printed form.").font(.footnote).foregroundColor(.muted) }
            }
        }
        .wavePage()
        .disabled(busy)
        .overlay { if form == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle(kind.title).navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(changed)
        .toolbar {
            if changed { ToolbarItem(placement: .navigationBarLeading) { Button("Back") { leaving = true } } }
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                if busy { ProgressView() }
                Button("Save") { Task { await run(save) } }.disabled(!changed || busy)
                Menu {
                    Button { Task { await run(download) } } label: { Label("Download Word", systemImage: "arrow.down.doc") }
                    Button(role: .destructive) { clearing = true } label: { Label("Clear form", systemImage: "trash") }
                } label: { Image(systemName: "ellipsis.circle") }.disabled(form == nil).accessibilityLabel("More")
            }
        }
        .confirmationDialog("Save your changes?", isPresented: $leaving, titleVisibility: .visible) {
            Button("Save") { Task { await run(save); if !changed { dismiss() } } }
            Button("Discard", role: .destructive) { dismiss() }
        }
        .confirmationDialog("Clear all filled fields? This also clears the saved form for this account.", isPresented: $clearing, titleVisibility: .visible) { Button("Clear form", role: .destructive) { Task { await run(clear) } } }
        .sheet(isPresented: $choosing) { NavigationStack { NamePicker(people: form?.people.list.map { JSON(["name": $0.text]) } ?? []) { person in if let key = form?.nameField.text { set(key, person.name.text) } } } }
        .sheet(isPresented: $picking) { NavigationStack { PolicyPicker(source: policies) { add($0) } } }
        .quickLookPreview($document)
        .task(id: session.workspace) { await load() }
    }

    @ViewBuilder private func row(_ form: JSON, _ field: JSON) -> some View {
        let key = field.key.text, label = field.label.text
        switch field.type.text {
        case "checkbox":
            Button { toggle(key) } label: {
                HStack { Text(label).foregroundColor(.navy).multilineTextAlignment(.leading); Spacer(); Image(systemName: checks.contains(key) ? "checkmark.square.fill" : "square").font(.title3).foregroundColor(.brand) }.contentShape(Rectangle())
            }
            .accessibilityAddTraits(checks.contains(key) ? .isSelected : [])
        case "date": DayField(label: label, day: text(field))
        case "textarea":
            VStack(alignment: .leading, spacing: 8) {
                if ["from", "to", "explanation"].contains(key) { Text(label).font(.footnote).foregroundColor(.muted) }
                TextField("Enter text", text: text(field), axis: .vertical).lineLimit(3...20).accessibilityLabel(label)
            }
            if kind == .paf, key == "narrative_17" { Button { picking = true } label: { Label("Add company policy", systemImage: "text.badge.plus") } }
        default:
            VStack(alignment: .leading, spacing: 4) {
                Text(label).font(.footnote).foregroundColor(.muted)
                HStack {
                    TextField(key == "detail_0_0" && kind == .investigation ? "Optional" : "", text: text(field)).autocorrectionDisabled().accessibilityLabel(label)
                    if key == form.nameField.text, !form.people.list.isEmpty { Button { choosing = true } label: { Image(systemName: "person.crop.circle.badge.plus") }.buttonStyle(.borderless).accessibilityLabel("Choose employee") }
                }
            }
        }
    }

    private func text(_ field: JSON) -> Binding<String> {
        let key = field.key.text, limit = max(1, field.maxLength.int)
        return Binding(get: { texts[key] ?? "" }, set: { set(key, String($0.prefix(limit))) })
    }
    private func set(_ key: String, _ value: String) {
        guard texts[key] ?? "" != value else { return }
        texts[key] = value
        changed = true
    }
    private func toggle(_ key: String) {
        if checks.contains(key) { checks.remove(key) } else {
            if let group = WordForm.choice(key) { checks = checks.filter { WordForm.choice($0) != group } }
            checks.insert(key)
        }
        changed = true
    }
    private func add(_ policy: JSON) {
        let current = (texts["narrative_17"] ?? "").trimmingCharacters(in: .whitespacesAndNewlines), line = policy.number.text + ". " + policy.text_
        let limit = form?.fields.list.first { $0.key.text == "narrative_17" }?.maxLength.int ?? 0
        let next = current.isEmpty ? line : current + "\n\n" + line
        if next.count > limit { problem = "Company Policy is full. Shorten the text before adding another policy." } else { set("narrative_17", next) }
    }

    private func load() async {
        guard !changed else { return }
        do {
            let latest = try await API.shared.load(path)
            guard !Task.isCancelled else { return }
            form = latest
            show(latest)
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func show(_ saved: JSON) {
        texts = [:]
        checks = []
        for field in form?.fields.list ?? [] {
            let value = saved.values[field.key.text]
            if field.type.text == "checkbox" { if value.bool { checks.insert(field.key.text) } } else { texts[field.key.text] = value.text }
        }
        message = saved.updatedAt.exists ? "Saved by \(saved.updatedBy.text) · \(saved.updatedAt.pacificTime)" : "New form · " + JSON.joined(form?.scope.station ?? JSON(), form?.scope.account ?? JSON())
        changed = false
    }

    private func run(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        do { try await work() } catch { problem = error.localizedDescription }
    }

    private func save() async throws {
        guard changed, let form else { return }
        var values: [String: Any] = [:]
        for field in form.fields.list { values[field.key.text] = field.type.text == "checkbox" ? checks.contains(field.key.text) as Any : texts[field.key.text] ?? "" }
        update(try await API.shared.load(path, body: ["revision": form.revision.int, "values": values]))
    }

    private func clear() async throws { update(try await API.shared.load(path + "/clear", body: ["revision": form?.revision.int ?? 0, "confirmClear": true])) }

    private func update(_ saved: JSON) {
        var next = form?.raw as? [String: Any] ?? [:]
        next.merge(saved.raw as? [String: Any] ?? [:]) { $1 }
        form = JSON(next)
        show(saved)
    }

    private func download() async throws {
        try await save()
        document = try await API.shared.file(path + "/export", name: (form?.title.text ?? kind.title).replacingOccurrences(of: "[^A-Za-z0-9]+", with: "_", options: .regularExpression) + ".docx")
    }
}

/// A date that may stay empty.
private struct DayField: View {
    var label: String
    @Binding var day: String
    private static let format: DateFormatter = {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = "yyyy-MM-dd"
        return format
    }()

    var body: some View {
        if let date = Self.format.date(from: day) {
            HStack {
                DatePicker(label, selection: Binding(get: { date }, set: { day = Self.format.string(from: $0) }), displayedComponents: .date)
                Button { day = "" } label: { Image(systemName: "xmark.circle.fill").foregroundColor(.muted) }.buttonStyle(.borderless).accessibilityLabel("Clear \(label)")
            }
        } else {
            LabeledContent(label) { Button("Add date") { day = Self.format.string(from: Date()) }.buttonStyle(.borderless) }
        }
    }
}

private struct PolicyPicker: View {
    @Environment(\.dismiss) private var dismiss
    var source: JSON
    var choose: (JSON) -> Void
    @State private var query = ""

    var body: some View {
        let items = source.items.list.filter { query.isEmpty || ($0.number.text + ". " + $0.text_).localizedCaseInsensitiveContains(query) }
        List {
            Section {
                ForEach(items, id: \.number.text) { item in
                    Button { choose(item); dismiss() } label: { HStack(alignment: .firstTextBaseline) { Text(item.number.text + ".").bold(); Text(item.text_) }.font(.subheadline).foregroundColor(.navy).multilineTextAlignment(.leading) }
                }
            } header: { Text(source.title.text) } footer: { Text(source.source.text + " · pp. " + source.pages.text) }
        }
        .wavePage()
        .searchable(text: $query, prompt: "Number or keyword")
        .navigationTitle("Company Policy").navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
    }
}

private extension JSON {
    /// The server's own value named "text".
    var text_: String { self["text"].text }
}
