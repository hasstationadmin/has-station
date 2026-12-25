import SwiftUI
import UIKit
import QuickLook

/// The cell being typed in. Leaving the cell enters it, as in Excel; the store then saves by itself.
@MainActor
final class SheetEditor: ObservableObject {
    let store: ReportStore
    @Published private(set) var active: String?
    @Published var text = ""
    @Published var problem = ""
    /// What the bar calls the cell, e.g. "4 THU · STA".
    @Published private(set) var name = ""
    /// The cells the arrows walk through, set by the page.
    var order: () -> [String] = { [] }
    var naming: (String) -> String = { $0 }

    init(store: ReportStore) { self.store = store }

    var cell: JSON { active.flatMap { store.cells[$0] } ?? JSON() }

    func select(_ address: String) {
        guard address != active, store.cells[address]?.editable.bool == true, commit() else { return }
        open(address)
    }

    private func open(_ address: String) {
        store.editing = true
        active = address
        name = naming(address)
        text = ReportCell.editing(store.cells[address] ?? JSON())
        problem = ""
    }

    /// False when the entry is not valid; the cell then stays open with the reason.
    @discardableResult func commit() -> Bool {
        guard let active else { return true }
        guard text != ReportCell.editing(cell) else { return true }
        do {
            try store.enter(active, text)
            problem = ""
            return true
        } catch {
            problem = error.localizedDescription
            return false
        }
    }

    func close() {
        guard active != nil, commit() else { return }
        leave()
    }

    /// Closes the bar without the entry when that is not valid. Used when the page goes away.
    func leave() {
        commit()
        drop()
    }

    func drop() {
        active = nil
        problem = ""
        store.editing = false
    }

    func move(_ step: Int) {
        guard let active, commit() else { return }
        let cells = order()
        guard let index = cells.firstIndex(of: active), cells.indices.contains(index + step) else { return }
        open(cells[index + step])
    }

    /// The same column in the next row that can be typed in.
    func down() {
        guard let active, commit() else { return }
        let column = active.prefix { $0.isLetter }
        let cells = order().filter { $0.prefix { $0.isLetter } == column }
        guard let index = cells.firstIndex(of: active), cells.indices.contains(index + 1) else { close(); return }
        open(cells[index + 1])
    }

    func undo() { guard commit() else { return }; store.undo(); refresh() }
    func redo() { guard commit() else { return }; store.redo(); refresh() }
    private func refresh() { if active != nil { text = ReportCell.editing(cell) } }
}

/// One cell of a sheet: tap to type, hold to copy or paste.
struct SheetCell: View {
    @ObservedObject var store: ReportStore
    @ObservedObject var editor: SheetEditor
    var address: String
    var width: CGFloat
    /// The server says this cell still needs an entry.
    var missing = false
    var alignment: Alignment = .center
    var lines: Int? = 3

    var body: some View {
        let cell = store.cells[address] ?? JSON(), format = store.formats[address] ?? JSON(), active = editor.active == address, editable = cell.editable.bool
        let text = active ? editor.text : store.shown(address)
        Text(text.isEmpty ? " " : text)
            .font(.system(size: 14, weight: format.bold.exists ? (format.bold.bool ? .bold : .regular) : cell.style.bold.bool ? .semibold : .regular))
            .italic(format.italic.bool)
            .underline(format.underline.bool)
            .foregroundColor(Color(sheet: format.color.text) ?? Color(hex: 0x1D385B))
            .lineLimit(lines)
            .multilineTextAlignment(place(format).horizontal == .leading ? .leading : place(format).horizontal == .trailing ? .trailing : .center)
            .padding(.horizontal, 5).padding(.vertical, 7)
            .frame(width: width, alignment: place(format))
            .frame(minHeight: 42, maxHeight: .infinity, alignment: place(format))
            .background(fill(cell, format, active, editable))
            .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xE3EAF5)).frame(width: 1) }
            .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xE3EAF5)).frame(height: 1) }
            .overlay { if active { Rectangle().strokeBorder(Color(hex: 0x458DE9), lineWidth: 2) } else if missing { Rectangle().strokeBorder(Color(hex: 0xE59A1C), lineWidth: 1.5) } }
            .contentShape(Rectangle())
            .onTapGesture { if editable { editor.select(address) } else { editor.close() } }
            .contextMenu {
                Button { UIPasteboard.general.string = store.shown(address) } label: { Label("Copy", systemImage: "doc.on.doc") }
                if editable {
                    Button { if let copied = UIPasteboard.general.string { editor.select(address); if editor.active == address { editor.text = copied.trimmingCharacters(in: .newlines); editor.commit() } } } label: { Label("Paste", systemImage: "doc.on.clipboard") }
                    Button(role: .destructive) { editor.select(address); if editor.active == address { editor.text = ""; editor.commit() } } label: { Label("Clear", systemImage: "xmark") }
                }
            }
            .id(address)
            .accessibilityElement()
            .accessibilityLabel(editor.naming(address))
            .accessibilityValue(text.isEmpty ? (missing ? "Missing" : "Empty") : text)
            .accessibilityAddTraits(editable ? .isButton : [])
    }

    private func place(_ format: JSON) -> Alignment {
        switch format.align.text { case "left": return .leading; case "right": return .trailing; case "center": return .center; default: return alignment }
    }

    private func fill(_ cell: JSON, _ format: JSON, _ active: Bool, _ editable: Bool) -> Color {
        if active { return Color(hex: 0xF1F7FF) }
        return Color(sheet: format.fill.text) ?? Color(sheet: cell.style.background.text) ?? (editable ? .white : Color(hex: 0xF7FAFE))
    }
}

extension Color {
    /// "#rrggbb" as people pick it, or "AARRGGBB" as Excel keeps it.
    init?(sheet text: String) {
        let digits = text.hasPrefix("#") ? String(text.dropFirst()) : text.count == 8 ? String(text.dropFirst(2)) : ""
        guard digits.count == 6, let value = UInt32(digits, radix: 16) else { return nil }
        self.init(hex: value)
    }
}

/// A heading cell of a sheet.
struct SheetHeading: View {
    var text: String
    var width: CGFloat
    var body: some View {
        Text(text).font(.system(size: 12, weight: .semibold)).foregroundColor(Color(hex: 0x284367)).multilineTextAlignment(.center)
            .padding(.horizontal, 4).padding(.vertical, 9)
            .frame(width: width).frame(maxHeight: .infinity)
            .background(Color(hex: 0xEDF3FF))
            .overlay(alignment: .trailing) { Rectangle().fill(Color(hex: 0xD3DEF0)).frame(width: 1) }
            .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xD3DEF0)).frame(height: 1) }
    }
}

/// The typing bar above the keyboard, for the cell that is open.
struct SheetEditingBar: View {
    @ObservedObject var store: ReportStore
    @ObservedObject var editor: SheetEditor
    @FocusState private var typing: Bool

    private static let colors: [(String, String)] = [("Black", "#111111"), ("Blue", "#1b56b3"), ("Green", "#0a8f5c"), ("Red", "#c62839"), ("Orange", "#b45309")]
    private static let fills: [(String, String)] = [("White", "#ffffff"), ("Yellow", "#fff2a8"), ("Green", "#d5f2dc"), ("Blue", "#d6e8ff"), ("Red", "#ffd9dc"), ("Orange", "#ffe3bf")]

    var body: some View {
        if let active = editor.active {
            let cell = editor.cell, choices = cell.choices.list.map(\.text)
            VStack(alignment: .leading, spacing: 8) {
                if !editor.problem.isEmpty { Text(editor.problem).font(.footnote).foregroundColor(.bad) }
                HStack(spacing: 2) {
                    Text(editor.name).font(.footnote.weight(.semibold)).foregroundColor(.muted).lineLimit(1)
                    Spacer(minLength: 4)
                    tool("arrow.uturn.backward", "Undo", off: !store.canUndo) { editor.undo() }
                    tool("arrow.uturn.forward", "Redo", off: !store.canRedo) { editor.redo() }
                    formatMenu(active)
                    Button("Done") { editor.close() }.font(.subheadline.weight(.semibold)).frame(minWidth: 50, minHeight: 36)
                }
                HStack(spacing: 4) {
                    TextField(cell.type.text == "time" ? "HH:MM" : cell.formulaAllowed.bool ? "Number or =formula" : "", text: $editor.text, axis: cell.multiline.bool ? .vertical : .horizontal)
                        .lineLimit(cell.multiline.bool ? 1...4 : 1...1)
                        .focused($typing)
                        .keyboardType(cell.type.text == "time" || cell.formulaAllowed.bool ? .numbersAndPunctuation : .default)
                        .autocorrectionDisabled().textInputAutocapitalization(cell.multiline.bool ? .sentences : .characters)
                        .submitLabel(.next).onSubmit { editor.down(); typing = editor.active != nil }
                        .padding(.horizontal, 12).padding(.vertical, 9)
                        .background(Color.white, in: RoundedRectangle(cornerRadius: 10))
                        .overlay(RoundedRectangle(cornerRadius: 10).stroke(Color(hex: 0x458DE9), lineWidth: 1.5))
                        .accessibilityLabel(editor.name)
                    if !choices.isEmpty {
                        Menu { ForEach(choices, id: \.self) { choice in Button(choice) { editor.text = choice } } } label: { Image(systemName: "list.bullet").frame(width: 38, height: 38) }.accessibilityLabel("Choose")
                    }
                    tool("chevron.left", "Previous cell") { editor.move(-1) }
                    tool("chevron.right", "Next cell") { editor.move(1) }
                    tool("chevron.down", "Cell below") { editor.down() }
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 8)
            .background(Color(hex: 0xEAF2FD).shadow(.drop(color: Color.navy.opacity(0.14), radius: 6, y: -2)))
            .buttonStyle(.borderless)
            .onAppear { typing = true }
        }
    }

    private func tool(_ icon: String, _ label: String, off: Bool = false, _ action: @escaping () -> Void) -> some View {
        Button(action: action) { Image(systemName: icon).frame(width: 36, height: 36) }.disabled(off).accessibilityLabel(label)
    }

    private func formatMenu(_ active: String) -> some View {
        let format = store.formats[active] ?? JSON()
        func toggle(_ title: String, _ icon: String, _ key: String) -> some View {
            Button { store.setFormat(active, key, !format[key].bool) } label: { Label(title, systemImage: format[key].bool ? "checkmark" : icon) }
        }
        return Menu {
            toggle("Bold", "bold", "bold")
            toggle("Italic", "italic", "italic")
            toggle("Underline", "underline", "underline")
            Menu("Align") { ForEach(["left", "center", "right"], id: \.self) { side in Button(side.capitalized) { store.setFormat(active, "align", side) } } }
            Menu("Text color") { ForEach(Self.colors, id: \.1) { name, value in Button(name) { store.setFormat(active, "color", value) } } }
            Menu("Fill color") { ForEach(Self.fills, id: \.1) { name, value in Button(name) { store.setFormat(active, "fill", value) } } }
        } label: { Image(systemName: "textformat").frame(width: 36, height: 36) }
        .accessibilityLabel("Format")
    }
}

/// The page around the DA and WWH sheets: account and month, how it is saved, the typing bar and the menu.
struct SheetPage<Content: View, Actions: View>: View {
    @ObservedObject var store: ReportStore
    @ObservedObject var editor: SheetEditor
    @EnvironmentObject private var session: Session
    @Environment(\.scenePhase) private var phase
    @Environment(\.tabShown) private var tabShown
    var title: String
    var parts: [String] = []
    @ViewBuilder var content: (JSON) -> Content
    @ViewBuilder var actions: () -> Actions
    @State private var document: URL?
    @State private var downloading = false
    @State private var history = false

    var body: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    heading
                    if !store.problem.isEmpty { LoadProblem(text: store.problem) { Task { await store.load() } } }
                    if let sheet = store.sheet { content(sheet) }
                }
                .padding(.horizontal, 12).padding(.vertical, 10)
            }
            .refreshable { await store.load() }
            .onChange(of: editor.active) { address in
                guard let address else { return }
                // The keyboard first has to take its place.
                Task {
                    try? await Task.sleep(nanoseconds: 350_000_000)
                    if editor.active == address { withAnimation { proxy.scrollTo(address) } }
                }
            }
            .onChange(of: store.sheet?.month.text) { month in
                guard month == ReportStore.thisMonth, store.kind == "da" else { return }
                // After the days are on the page.
                Task {
                    try? await Task.sleep(nanoseconds: 100_000_000)
                    proxy.scrollTo("day" + String(Int(AccountStatistics.today.suffix(2)) ?? 1), anchor: .top)
                }
            }
        }
        .background(PageBackground())
        .disabled(store.busy)
        .overlay { if store.sheet == nil, store.problem.isEmpty { ProgressView() } }
        .safeAreaInset(edge: .bottom, spacing: 0) { SheetEditingBar(store: store, editor: editor) }
        .navigationTitle(title).navigationBarTitleDisplayMode(.inline)
        .toolbar {
            if store.busy || downloading { ProgressView() }
            Menu {
                Button { Task { await download() } } label: { Label("Download Excel", systemImage: "arrow.down.doc") }.disabled(store.sheet == nil)
                Button { history = true } label: { Label("Recent changes", systemImage: "clock.arrow.circlepath") }.disabled(store.changes.isEmpty)
                actions()
            } label: { Image(systemName: "ellipsis.circle") }.accessibilityLabel("More")
        }
        .task(id: store.key + (session.workspace?.label ?? "")) { await store.open() }
        .onChange(of: phase) { now in if now != .active { editor.commit(); Task { await store.flush() } } }
        // Another tab can change the account: everything typed here is saved before that.
        .onChange(of: tabShown) { shown in if !shown { editor.leave(); Task { await store.flush() } } }
        .onChange(of: session.workspace?.label) { _ in editor.drop() }
        .onDisappear { editor.leave(); Task { await store.flush() } }
        .sheet(isPresented: $history) { NavigationStack { SheetHistory(rows: store.changes) } }
        .quickLookPreview($document)
    }

    private var heading: some View {
        VStack(spacing: 10) {
            HStack(spacing: 7) {
                Text("Account:").foregroundColor(Color(hex: 0x355779))
                Text(JSON.joined(store.sheet?.scope.station ?? JSON(), store.sheet?.scope.account ?? JSON(), by: "/")).fontWeight(.bold).foregroundColor(Color(hex: 0x17304E))
                    .padding(.horizontal, 9).padding(.vertical, 3).background(Color(hex: 0xFFDF60), in: RoundedRectangle(cornerRadius: 6))
                Spacer(minLength: 0)
                step(-1, "chevron.left", "Previous month").disabled(store.month <= "2026-01")
                Text(ReportMonth.title(store.month)).fontWeight(.semibold).foregroundColor(.navy).lineLimit(1).minimumScaleFactor(0.7)
                step(1, "chevron.right", "Next month")
            }
            .font(.subheadline)
            if parts.count > 1 {
                Picker("Airline", selection: Binding(get: { store.part }, set: { part in if editor.commit() { editor.leave(); Task { await store.show(part: part) } } })) {
                    ForEach(parts, id: \.self) { Text($0).tag(String?.some($0)) }
                }.pickerStyle(.segmented)
            }
            if !store.status.isEmpty {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(store.status).foregroundColor(store.conflict ? .bad : .muted).frame(maxWidth: .infinity, alignment: .leading)
                    if store.conflict { Button("Review latest version") { editor.leave(); Task { await store.review() } }.fontWeight(.semibold) }
                }
                .font(.footnote)
            }
        }
        .buttonStyle(.borderless)
        .card(12)
    }

    private func step(_ by: Int, _ icon: String, _ label: String) -> some View {
        Button { if editor.commit() { editor.leave(); Task { await store.show(month: ReportMonth.step(store.month, by)) } } } label: { Image(systemName: icon).frame(width: 34, height: 40) }.accessibilityLabel(label)
    }

    private func download() async {
        guard editor.commit() else { return }
        downloading = true
        defer { downloading = false }
        do { document = try await store.export() } catch { store.problem = error.localizedDescription }
    }
}

private struct SheetHistory: View {
    @Environment(\.dismiss) private var dismiss
    var rows: [JSON]

    var body: some View {
        List(Array(rows.reversed().enumerated()), id: \.offset) { _, row in
            VStack(alignment: .leading, spacing: 2) {
                Text(JSON.joined(row.name, row.action, by: " · ")).font(.subheadline.weight(.semibold)).foregroundColor(.navy)
                Text(row.at.pacificTime).font(.footnote).foregroundColor(.muted)
                let cells = row.cells.list.map(\.text)
                if !cells.isEmpty { Text(cells.prefix(12).joined(separator: ", ") + (cells.count > 12 ? " +\(cells.count - 12)" : "")).font(.footnote).foregroundColor(.muted) }
            }
        }
        .wavePage()
        .navigationTitle("Recent changes").navigationBarTitleDisplayMode(.inline)
        .toolbar { Button("Close") { dismiss() } }
    }
}

/// A white card that opens and closes, with the website's pale blue heading.
struct SheetCard<Content: View>: View {
    var title: String
    var detail = ""
    @Binding var open: Bool
    @ViewBuilder var content: () -> Content

    var body: some View {
        VStack(spacing: 0) {
            Button { withAnimation(.easeInOut(duration: 0.15)) { open.toggle() } } label: {
                HStack(spacing: 7) {
                    Text(title).font(.subheadline.weight(.bold)).foregroundColor(Color(hex: 0x183858))
                    Spacer(minLength: 4)
                    Text(detail).font(.caption).foregroundColor(Color(hex: 0x537193)).lineLimit(1)
                    Image(systemName: "chevron.right").font(.footnote).foregroundColor(Color(hex: 0x537193)).rotationEffect(.degrees(open ? 90 : 0))
                }
                .padding(.horizontal, 12).frame(minHeight: 46)
                .background(LinearGradient(colors: [Color(hex: 0xE2EDFC), Color(hex: 0xEDF4FF)], startPoint: .leading, endPoint: .trailing))
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityHint(open ? "Closes" : "Opens")
            if open { content() }
        }
        .background(Color.white)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(Color(hex: 0xCCDCF1), lineWidth: 1))
    }
}
