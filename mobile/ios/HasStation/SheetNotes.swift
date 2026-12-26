import SwiftUI

/// The comments of each week. A week has one cell in the sheet; its rows here are the lines of that cell,
/// so the website and Excel show the same text.
struct SheetNotes: View {
    @ObservedObject var store: ReportStore
    @ObservedObject var editor: SheetEditor
    var title: String
    /// The sheet row of week 1.
    var first: Int

    private struct Spot: Hashable { var address: String, line: Int }
    /// The week being typed in, with rows that are still empty.
    @State private var draft: (address: String, lines: [String])?
    @State private var removing: String?
    @State private var problem = ""
    @FocusState private var spot: Spot?

    var body: some View {
        VStack(spacing: 0) {
            if !problem.isEmpty { Text(problem).font(.footnote).foregroundColor(.bad).padding(10) }
            ForEach(0..<6, id: \.self) { week in part(week + 1, "B\(first + week)") }
        }
        .onChange(of: spot) { now in
            if now != nil { editor.close(); store.editing = true }
            else if editor.active == nil { store.editing = false }
            if now?.address != draft?.address { draft = nil }
        }
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                if spot != nil { Spacer(); Button("Done") { spot = nil } }
            }
        }
        .onDisappear { if draft != nil { draft = nil; if editor.active == nil { store.editing = false } } }
        .confirmationDialog("Remove the last row and its text?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible, presenting: removing) { address in
            Button("Remove", role: .destructive) { drop(address) }
        }
    }

    private func part(_ week: Int, _ address: String) -> some View {
        let rows = lines(address), editable = store.cells[address]?.editable.bool == true
        return VStack(spacing: 0) {
            HStack(spacing: 8) {
                Text("Week \(week)").font(.footnote.weight(.semibold)).foregroundColor(.muted)
                Spacer()
                if editable {
                    Button("− row") { if rows.last?.isEmpty == false { removing = address } else { drop(address) } }.disabled(rows.count < 2).accessibilityLabel("Remove a row from week \(week)")
                    Button("+ row") { add(address, after: rows.count - 1) }.accessibilityLabel("Add a row to week \(week)")
                }
            }
            .font(.footnote.weight(.semibold)).buttonStyle(.bordered).tint(Color(hex: 0x2572CE))
            .padding(.horizontal, 10).padding(.vertical, 5).background(Color(hex: 0xF8FBFF))
            ForEach(rows.indices, id: \.self) { line in
                row(address, line, rows[line], editable).accessibilityLabel("Week \(week), \(title), row \(line + 1)")
            }
        }
    }

    private func row(_ address: String, _ line: Int, _ text: String, _ editable: Bool) -> some View {
        let here = Spot(address: address, line: line)
        return TextField("", text: Binding(get: { text }, set: { type(address, line, $0) }), axis: .vertical)
            .font(.system(size: 14)).foregroundColor(Color(hex: 0x1D385B)).lineLimit(1...8)
            .focused($spot, equals: here).disabled(!editable)
            .padding(.horizontal, 10).padding(.vertical, 9).frame(maxWidth: .infinity, minHeight: 40, alignment: .leading)
            .background(spot == here ? Color(hex: 0xF1F7FF) : .white)
            .overlay { if spot == here { Rectangle().strokeBorder(Color(hex: 0x458DE9), lineWidth: 2) } }
            .overlay(alignment: .bottom) { Rectangle().fill(Color(hex: 0xE3EAF5)).frame(height: 1) }
    }

    private func lines(_ address: String) -> [String] {
        if let draft, draft.address == address { return draft.lines }
        return store.shown(address).components(separatedBy: "\n")
    }

    private func type(_ address: String, _ line: Int, _ text: String) {
        var rows = lines(address)
        guard rows.indices.contains(line), rows[line] != text else { return }
        // Return, or pasted text of several lines, makes more rows.
        let parts = text.replacingOccurrences(of: "\r\n", with: "\n").components(separatedBy: "\n")
        rows.replaceSubrange(line...line, with: parts)
        save(address, rows)
        if parts.count > 1 { focus(Spot(address: address, line: line + parts.count - 1)) }
    }

    private func add(_ address: String, after line: Int) {
        var rows = lines(address)
        rows.insert("", at: line + 1)
        draft = (address, rows)
        focus(Spot(address: address, line: line + 1))
    }

    private func drop(_ address: String) {
        let rows = lines(address)
        guard rows.count > 1 else { return }
        if let spot, spot.address == address, spot.line == rows.count - 1 { self.spot = Spot(address: address, line: rows.count - 2) }
        save(address, Array(rows.dropLast()))
    }

    private func focus(_ next: Spot) {
        // The new row has to be on the page first.
        Task { try? await Task.sleep(nanoseconds: 60_000_000); spot = next }
    }

    private func save(_ address: String, _ rows: [String]) {
        draft = (address, rows)
        var text = rows.joined(separator: "\n")
        while text.hasSuffix("\n") { text.removeLast() }
        do { try store.enter(address, text, typing: true); problem = "" } catch { problem = error.localizedDescription }
    }
}
