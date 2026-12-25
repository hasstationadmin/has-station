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

    private static func cell(_ value: Any, _ type: String = "text", formula: String? = nil, formulaAllowed: Bool = false, numFmt: String = "", fill: String = "", multiline: Bool = false, editable: Bool = true) -> [String: Any] {
        var cell: [String: Any] = ["value": value, "type": type, "editable": editable, "formulaAllowed": formulaAllowed, "numFmt": numFmt, "multiline": multiline, "maxLength": 4000]
        if let formula { cell["formula"] = formula }
        if !fill.isEmpty { cell["style"] = ["background": fill] }
        return cell
    }

    /// Five lines a day, like the real form: day 1 starts in row 6.
    private static var daily: [String: Any] {
        var cells: [String: Any] = [:]
        let names = ["TUE", "WED", "THU", "FRI", "SAT", "SUN", "MON"], count = ReportMonth.days(month)
        for day in 1...count {
            let start = 6 + (day - 1) * 5
            cells["A\(start)"] = cell(day, editable: false)
            cells["B\(start)"] = cell(names[(day - 1) % 7], editable: false)
            for row in start..<start + 5 {
                for column in ["C", "D", "E", "F", "G", "H", "I", "J", "K", "O", "P"] {
                    let time = ["E", "F", "G", "H", "I"].contains(column)
                    cells["\(column)\(row)"] = cell("", time ? "time" : "text", formulaAllowed: time || column == "K", multiline: column == "J")
                }
            }
            cells["L\(start)"] = cell(day <= 24 ? 2 : 0, formulaAllowed: true)
            cells["M\(start)"] = cell(day == 3 ? 1 : 0, formulaAllowed: true)
            if day % 7 == 1 { cells["N\(start)"] = cell(0, formula: "SUM(L\(start):L\(min(start + 34, 5 + count * 5)))", editable: false) }
            guard day <= 24 else { continue }
            func fill(_ row: Int, _ values: [String: Any]) { for (column, value) in values { var one = cells["\(column)\(row)"] as? [String: Any] ?? [:]; one["value"] = value; cells["\(column)\(row)"] = one } }
            fill(start, ["C": "SQ12", "D": "A350-900", "E": 0.7986, "F": 0.7944, "K": 240 + day])
            fill(start + 1, ["C": "SQ11", "D": "A350-900", "G": 0.9063, "H": 0.9111, "I": 0.9236, "K": 251])
            if day == 3 { fill(start + 1, ["J": "0:12 / 93 / Late arrival of inbound aircraft"]) }
            if day == 24 { fill(start, ["F": ""]) }
        }
        let last = 6 + 23 * 5
        return sheet(["cells": cells, "calculated": [String: Any](), "days": (1...count).map { ["day": $0, "start": 6 + ($0 - 1) * 5, "end": 10 + ($0 - 1) * 5] }, "extraRows": [String: Int](), "updatedBy": "Demo Employee", "updatedAt": Demo.now,
                      "completion": ["rows": [["row": last, "day": 24, "flight": "SQ12", "complete": false, "missing": [["address": "F\(last)", "label": "ATA"]]] as [String: Any]]]])
    }

    private static var weekly: [String: Any] {
        var cells: [String: Any] = [:]
        let green = "FF92D050", yellow = "FFFFFF00", red = "FFFF9C9C"
        for row in 5...10 {
            let used = row <= 8
            cells["A\(row)"] = cell(row - 4, editable: false)
            cells["B\(row)"] = cell(["1-3 DEC", "4-10 DEC", "11-17 DEC", "18-24 DEC", "25-31 DEC", ""][row - 5], editable: false)
            for column in ["C", "F", "G", "H", "I", "K", "L", "M", "N", "T", "U", "V", "W", "X", "Y"] { cells["\(column)\(row)"] = cell("", formulaAllowed: true, numFmt: "0.00") }
            if used { for (column, value) in [("C", 21.5), ("F", 280.0), ("G", 12.5), ("I", 3.0), ("K", 8.0), ("Y", 14.0)] { cells["\(column)\(row)"] = cell(value, formulaAllowed: true, numFmt: column == "Y" ? "0" : "0.00") } }
            cells["Z\(row)"] = cell(used ? 14 : 0, editable: false)
            cells["AA\(row)"] = cell(used ? 3464 : 0, editable: false)
            cells["D\(row)"] = cell(0, formula: "C\(row)*(X\(row)+Z\(row))", numFmt: "0.00", fill: yellow, editable: false)
            cells["E\(row)"] = cell(0, formula: "SUM(F\(row)+(G\(row)*1.5)+(H\(row)*2)+I\(row))", numFmt: "0.00", fill: green, editable: false)
            cells["J\(row)"] = cell(0, formula: "SUM(K\(row)+(L\(row)*1.5)+(M\(row)*2)+N\(row))", numFmt: "0.00", fill: green, editable: false)
            cells["O\(row)"] = cell(0, formula: "SUM((E\(row)-J\(row))-D\(row))", numFmt: "0.00", fill: red, editable: false)
        }
        for column in ["D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "O", "T", "U", "V", "W", "X", "Y", "Z", "AA"] {
            cells["\(column)11"] = cell(0, formula: "SUM(\(column)5:\(column)10)", numFmt: ["Y", "Z", "AA"].contains(column) ? "0" : "0.00", editable: false)
        }
        for row in Array(13...18) + Array(20...25) { cells["B\(row)"] = cell(row == 13 ? "Two extra agents for a delayed flight.\nGate change on Dec 2." : "", multiline: true) }
        return sheet(["cells": cells, "calculated": [String: Any](), "hiddenColumns": [16, 17, 18, 19, 28, 29], "updatedBy": "Demo Employee", "updatedAt": Demo.now])
    }

    static var recharge: [String: Any] {
        let count = ReportMonth.days(month), first = [4.0, 1.5] + [Double](repeating: 0, count: 10)
        var totals: [String: Any] = [:], flights: [String: Any] = [:]
        for day in 1...count { totals["\(day)"] = [Double](repeating: 0, count: 12); flights["\(day)"] = "SQ12/SQ11" }
        totals["2"] = first
        let lines: [[String: Any]] = [["row": 23, "name": "Alex Sample", "role": "Agent", "category": "ST", "hours": 4.0, "reason": "Gate"], ["row": 24, "name": "Sam Sample", "role": "Agent", "category": "T5", "hours": 1.5, "reason": ""]]
        return ["month": month, "scope": Demo.scope, "revision": 1, "roles": ["Agent", "Supervisor", "Duty Manager"], "roleLabels": ["AGENT", "SUPERVISOR", "DUTY MANAGER"], "periods": [["label": "12/1 - 12/7"]], "totals": totals, "dayFlights": flights,
                "entries": [["id": "c1", "day": 2, "flight": "SQ11", "reason": "Late arrival of inbound aircraft", "rowRemarksIndependent": true, "fields": ["B9": "SQ11", "F9": "2130", "I9": "2145", "B10": "93", "F10": "2150", "I10": "2320"], "lines": lines] as [String: Any]],
                "form": ["fields": RechargeDraft.legs.flatMap { $0 }]] as [String: Any]
    }

    static func reply(_ path: String) -> Any? {
        guard path.hasPrefix("/has-report-api/") else { return nil }
        switch String(path.dropFirst("/has-report-api/".count)) {
        case "da/" + month:
            return daily
        case "wwh/" + month:
            return weekly
        case "terrific/" + month:
            return sheet(["rows": 12, "cells": cells(["A3": 10, "B3": "Alex Sample", "C3": "alex@example.com", "D3": "Compliment", "A4": 10, "B4": "Sam Sample", "C4": "sam@example.com", "D4": "Manager Direction"]),
                          "defaults": ["issuedBy": "Demo Employee", "message": "Thank you!", "recipients": [["name": "Alex Sample", "email": "alex@example.com"]]] as [String: Any]])
        case "rechargeable/" + month:
            return recharge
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
