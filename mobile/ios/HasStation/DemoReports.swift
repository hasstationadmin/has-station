#if DEBUG
import Foundation

/// Made-up report replies for the cloud Mac's screenshots.
enum DemoReports {
    private static let month = ReportStore.thisMonth

    private static func cells(_ values: [String: Any], calculated: [String: Any] = [:]) -> [String: Any] {
        var cells: [String: Any] = [:]
        for (address, value) in values { cells[address] = ["value": value, "editable": true, "type": value is String ? "text" : "number", "maxLength": 1000] as [String: Any] }
        for (address, value) in calculated { cells[address] = ["value": value, "formula": "demo", "editable": false, "type": "number", "numFmt": "0.00"] as [String: Any] }
        return cells
    }

    private static func sheet(_ more: [String: Any]) -> [String: Any] {
        ["month": month, "scope": Demo.scope, "revision": 1, "layoutRevision": 0, "history": [["at": Demo.now, "name": "Demo Employee", "action": "Edited", "cells": ["C2"]] as [String: Any]]].merging(more) { $1 }
    }

    static func reply(_ path: String) -> Any? {
        guard path.hasPrefix("/has-report-api/") else { return nil }
        switch String(path.dropFirst("/has-report-api/".count)) {
        case "da/" + month:
            var values: [String: Any] = [:]
            for (day, row) in [(1, 2), (2, 4), (3, 6)] {
                values.merge(["A\(row)": day, "B\(row)": ["TUE", "WED", "THU"][day - 1], "C\(row)": "SQ12", "D\(row)": "A350-900", "E\(row)": "19:10", "F\(row)": day == 1 ? "19:04" : "", "K\(row)": 240 + day, "M\(row)": 0, "C\(row + 1)": "SQ11", "D\(row + 1)": "A350-900", "G\(row + 1)": "21:45", "H\(row + 1)": "21:52", "K\(row + 1)": 251]) { $1 }
            }
            let days = (1...3).map { ["day": $0, "start": $0 * 2, "end": $0 * 2 + 1] }
            return sheet(["cells": cells(values, calculated: ["L2": 2, "L4": 2, "L6": 2]), "calculated": ["L2": 2, "L4": 2, "L6": 2], "days": days, "extraRows": [String: Int](),
                          "completion": ["rows": [["row": 4, "day": 2, "flight": "SQ12", "complete": false, "missing": [["address": "F4", "label": "ATA"]]] as [String: Any]]]])
        case "wwh/" + month:
            var values: [String: Any] = ["B13": "Two extra agents for a delayed flight.", "B35": "LAX", "C35": "12/03", "D35": "SQ11", "E35": "0:12", "F35": "Late boarding", "J35": "Gate briefing moved earlier"], totals: [String: Any] = ["D11": 1204.0, "E11": 1185.5, "J11": 42.0, "O11": -60.5, "Z11": 28, "AA11": 6930]
            for row in 5...8 {
                values.merge(["B\(row)": "12/\((row - 5) * 7 + 1) - 12/\((row - 5) * 7 + 7)", "C\(row)": 43, "F\(row)": 280, "G\(row)": 12.5, "H\(row)": 0, "I\(row)": 3]) { $1 }
                totals.merge(["D\(row)": 301.0, "E\(row)": 295.5, "J\(row)": 10.5, "O\(row)": row == 7 ? 8.25 : -16.0, "Z\(row)": 7, "AA\(row)": 1732]) { $1 }
            }
            return sheet(["cells": cells(values, calculated: totals), "calculated": totals])
        case "terrific/" + month:
            return sheet(["rows": 12, "cells": cells(["A3": 10, "B3": "Alex Sample", "C3": "alex@example.com", "D3": "Compliment", "A4": 10, "B4": "Sam Sample", "C4": "sam@example.com", "D4": "Manager Direction"]),
                          "defaults": ["issuedBy": "Demo Employee", "message": "Thank you!", "recipients": [["name": "Alex Sample", "email": "alex@example.com"]]] as [String: Any]])
        case "rechargeable/" + month:
            let blank = [Double](repeating: 0, count: 12), first = [4.0, 1.5] + [Double](repeating: 0, count: 10)
            return ["month": month, "scope": Demo.scope, "revision": 1, "entries": [["id": "c1", "day": 2, "flight": "SQ11", "lines": [["hours": 5.5]]] as [String: Any]], "roles": ["Agent", "Lead", "Supervisor"], "roleLabels": ["AGENT", "LEAD", "SUPERVISOR"],
                    "periods": [["label": "12/1 - 12/7"]], "totals": ["1": blank, "2": first], "dayFlights": ["1": "SQ12/SQ11", "2": "SQ12/SQ11"], "form": ["fields": [Any]()]] as [String: Any]
        case "word/discussion":
            let fields: [(String, String, String)] = [("employee", "Employee name", "text"), ("date", "Date", "date"), ("explanation", "Explanation", "textarea")]
            return ["kind": "discussion", "title": "Record of Discussion", "scope": Demo.scope, "revision": 1, "nameField": "employee", "people": ["Alex Sample"], "values": ["employee": "Alex Sample", "date": "2026-12-23"], "updatedAt": Demo.now, "updatedBy": "Demo Employee",
                    "fields": fields.map { ["key": $0.0, "label": $0.1, "type": $0.2, "maxLength": 2000] as [String: Any] }] as [String: Any]
        case "dashboard/" + month.prefix(4):
            return ["year": Int(month.prefix(4)) ?? 2026, "months": (1...12).map { number -> [String: Any] in
                let actual = 1150.0 + Double(number * 37 % 120), delays: [String: Any] = ["evaluated": 60, "total": 7, "under30": 4, "from30to59": 2, "atLeast60": 1]
                return ["month": month.prefix(5) + String(format: "%02d", number), "state": actual - 40 > 1180 ? "overrun" : "surplus", "hasDA": true, "hasWWH": true, "budgetHours": 1180, "actualHours": actual, "rechargeHours": 40, "netActualHours": actual - 40, "balanceHours": 1220 - actual, "flights": 60, "pax": 14200, "flightDelays": ["arrival": delays, "departure": delays]]
            }] as [String: Any]
        default: return nil
        }
    }
}
#endif
