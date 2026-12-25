import Foundation
import JavaScriptCore

/// The website's own spreadsheet formulas (has-report-math.js, copied into the app at build time), so totals change as soon as a cell is entered.
@MainActor
final class SheetMath {
    private let context: JSContext?

    init() {
        guard let url = Bundle.main.url(forResource: "has-report-math", withExtension: "js", subdirectory: "Site"), let source = try? String(contentsOf: url, encoding: .utf8), let context = JSContext() else { self.context = nil; return }
        context.evaluateScript(source)
        context.evaluateScript("""
        let cells = {};
        function load(text) { cells = JSON.parse(text); return JSON.stringify(hasReportMath.calculate(cells)); }
        function enter(address, text) {
          try {
            const typed = JSON.parse(text)[0], cell = { ...cells[address] };
            const value = (cell.formulaAllowed || cell.type === 'time') && /^[+-]?(?:\\d+\\.?\\d*|\\.\\d+)$/.test(String(typed)) ? Number(typed) : typed;
            hasReportMath.setInput(cell, value);
            const next = { ...cells, [address]: cell }, computed = hasReportMath.calculate(next);
            cells = next;
            return JSON.stringify({ value: cell.value, formula: cell.formula, computed });
          } catch (error) { return JSON.stringify({ error: error.message }); }
        }
        """)
        self.context = context
    }

    private func call(_ name: String, _ arguments: [Any]) -> JSON {
        guard let text = context?.objectForKeyedSubscript(name)?.call(withArguments: arguments)?.toString(), let reply = try? JSONSerialization.jsonObject(with: Data(text.utf8)) else { return JSON() }
        return JSON(reply)
    }

    private func text(_ value: Any) -> String { (try? JSONSerialization.data(withJSONObject: value)).map { String(decoding: $0, as: UTF8.self) } ?? "" }

    /// The result of every formula; nil when the rules could not be read.
    func load(_ cells: [String: Any]) -> [String: Any]? { call("load", [text(cells)]).raw as? [String: Any] }

    func enter(_ address: String, _ typed: Any) throws -> JSON {
        let reply = call("enter", [address, text([typed])])
        if reply.error.exists { throw APIError(message: reply.error.text) }
        guard reply.exists else { throw APIError(message: "This cell could not be changed. Reload the report and try again.") }
        return reply
    }
}
