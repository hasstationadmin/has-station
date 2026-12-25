#if DEBUG
import SwiftUI

/// Debug builds only: `-demo <screen>` answers every request with made-up data, so the cloud Mac can take
/// screenshots without an account. Screens: login, home, pbb, gate, question, move, moving, sign, done, epn, workspace, checklist, request, organization, employee, coverage, flights, qa, schedule, admin, profile,
/// help, setup, password, privacy, permissions, account, statistics, rules, report, da, wwh, rechargeable, terrific, discussion, hours, modify, day, duties, ops, opened (a Checklist group), orgtab (the Organization tab), tabs (Home, then Workspace after a few seconds).
enum Demo {
    static let argument: String? = {
        let list = ProcessInfo.processInfo.arguments
        guard let index = list.firstIndex(of: "-demo"), index + 1 < list.count else { return nil }
        return list[index + 1]
    }()
    /// The tab to open; every Jet Bridge step lives on the same tab.
    static let screen: String? = argument.map { $0 == "tabs" ? "home" : WorkspacePage(rawValue: $0) != nil ? "workspace" : $0 == "epn" || $0 == "update" ? "home" : ["login", "home", "workspace", "profile"].contains($0) ? $0 : $0 == "orgtab" ? "organization" : $0 == "opened" ? "workspace" : links[$0] != nil || $0.hasPrefix("verify") ? "login" : DemoPage.names.contains($0) ? "home" : "pbb" }
    static let links: [String: SiteLink] = ["help": .help, "setup": .setup, "password": .password(code: "demo"), "privacy": .privacy]

    static let now = ISO8601DateFormatter().string(from: Date())
    static let scope: [String: Any] = ["station": "LAX", "account": "SQ"]
    static let employee: [String: Any] = ["id": "E1", "name": "Demo Employee", "displayName": "Demo", "station": "LAX", "account": "SQ", "pbbId": "12345", "pbbExpiry": "2099-08-31", "pbbMscId": "67890", "pbbMscExpiry": "2099-08-31", "driver": true, "spotter": true]
    static var step: String { argument ?? "" }

    static var context: [String: Any] {
        ["accounts": [scope, ["station": "LAX", "account": "EK"]], "employee": employee, "date": "2026-12-23", "defaultFlights": [String](),
         "dashboard": true, "canConfigure": true, "flightSchedule": [["inbound": ["flightNo": "SQ12"], "outbound": ["flightNo": "SQ11"]]],
         "gateLocks": step == "pbb" ? [[String: Any]]() : [["flightNo": "SQ12", "gate": "152", "expiresAt": ISO8601DateFormatter().string(from: Date().addingTimeInterval(28_000))]],
         "serverTime": now, "gateEpoch": "demo", "gateRevision": 1]
    }

    static var record: [String: Any] {
        let stage = ["question", "move", "moving", "sign", "done"].firstIndex(of: step) ?? 0
        var record: [String: Any] = ["id": "r1", "station": "LAX", "account": "SQ", "date": "2026-12-23", "flightNo": "SQ12", "gate": "152", "bridge": "L1", "type": "arrival", "movement": "arrival",
                                     "revision": 1, "updatedAt": now, "ready": ["driver": stage > 1, "spotter": false], "owners": ["driver": "E1"], "signatures": [String: Any](), "delivery": ["status": "pending"]]
        var answers: [String: Any] = [:]
        for item in PBBQuestions.bundled where item.role == "driver" && (item.type ?? "arrival") == "arrival" && item.accountOnly == nil {
            if item.phase == "pre" ? stage > 0 : stage > 2 { answers[item.id] = true }
        }
        if stage == 0 { answers["started"] = true }
        record["answers"] = ["driver": answers, "spotter": [String: Any]()]
        if stage > 1 { record["movingAt"] = now }
        if stage > 2 { record["dockedAt"] = now }
        if stage == 4 { record["signatures"] = ["driver": ["employeeId": "E1", "name": "Demo Employee"]] }
        return record
    }

    /// A finished checklist of one jet bridge.
    private static func signed(_ bridge: String) -> [String: Any] {
        let signature: [String: Any] = ["employeeId": "E1", "name": "Demo Employee"]
        return record.merging(["id": "done-" + bridge, "bridge": bridge, "movingAt": now, "dockedAt": now, "completedAt": now, "signatures": ["driver": signature, "spotter": signature]]) { $1 }
    }

    static let existing: [String: Any] = ["exists": true, "canAddAccounts": true, "revision": 4, "employee": ["id": "E5", "name": "Alex Sample", "position": "Agent", "accounts": [scope]], "accountChoices": [["station": "LAX", "account": "EK"]]]
    static var tables: [String: Any] {
        let day: [String: Any] = ["date": "2026-12-22", "expectedFlights": 4, "coveredFlights": 3, "submittedArrivals": 2, "expectedArrivals": 2, "submittedDepartures": 1, "expectedDepartures": 2, "submittedChecklists": 6, "pending": 1]
        let place: [String: Any] = ["station": "LAX", "account": "SQ", "weeklyArrivals": 14, "weeklyDepartures": 14, "submittedFlights": 24, "expectedFlights": 28, "submittedChecklists": 60, "pending": 2]
        return ["daily": [day, day.merging(["date": "2026-12-23"]) { $1 }], "byScope": [place, place.merging(["account": "EK"]) { $1 }]]
    }

    static var accounts: [[String: Any]] {
        [["uid": "u5", "employeeId": "E5", "name": "Alex Sample", "email": "alex@example.com", "position": "Agent", "station": "LAX", "account": "SQ", "showAudit": true, "emailVerified": true, "lastHasLogin": now, "passkeyCount": 1,
          "pbbChecklistCount": 4, "pbbLicenses": [["id": "12345", "terminal": "TBIT", "expiry": "2099-08-31"]], "createdAt": now, "requestedBy": "Sky Supervisor"],
         ["uid": "u6", "employeeId": "E6", "name": "Sam Sample", "email": "sam@example.com", "position": "Lead", "station": "SFO", "account": "SQ", "disabled": true, "showAudit": true]]
    }
    static let features: [[String: Any]] = [
        ["key": "pbb.access", "group": "PBB", "label": "Jet Bridge", "description": "Open and sign checklists", "requires": [String]()],
        ["key": "pbb.dashboard", "group": "PBB", "label": "PBB Dashboard", "description": "See coverage", "requires": [String]()],
        ["key": "request.newAccess", "group": "Request", "label": "Request New Access", "description": "Ask for a new account", "requires": [String]()]]

    private static let checked: [String: Any] = ["at": now, "action": "review-profile", "name": "Demo Admin", "note": "Employee name and EID checked against employee records."]
    /// The same request after its approval.
    static var finished: [String: Any] {
        let approval: [String: Any] = ["at": now, "action": "approve", "name": "Demo Admin", "employeeId": "E1", "note": "ACCOUNT CREATED"]
        let end: [String: Any] = ["at": now, "action": "complete", "name": "System", "note": "No requester confirmation required."]
        return reviewed.merging(["id": "n10", "status": "completed", "canReview": false, "canRecall": true, "approvals": [approval], "history": [["action": "submit", "name": "Demo Employee", "at": now], checked, approval, end]]) { $1 }
    }
    /// A new access request whose account has to be made by hand.
    static var reviewed: [String: Any] {
        ["id": "n9", "title": "LAX/SQ Request New Access", "status": "pending", "revision": 2, "canReview": true, "employee": employee, "updatedAt": now, "approvals": [Any](),
         "fields": ["name": "Robin Sample", "position": "Agent", "eid": "0009", "email": "robin@example.com", "station": "LAX", "account": "SQ"],
         "automation": ["status": "manual", "reason": "No clear reporting manager was found for this title and account. Choose Reports to in Processing."],
         "profileReview": checked, "history": [["action": "submit", "name": "Demo Employee", "at": now], checked]]
    }

    /// Every kind of day the coverage calendar can show.
    static var calendar: [String: Any] {
        let covered = [2, 2, 1, 0, 1, 2, 2], spotter = [0, 0, 1, 0, 0, 0, 0], driver = [0, 0, 0, 0, 1, 0, 0]
        let daily: [[String: Any]] = (1...23).map { day in
            let kind = day == 23 ? 2 : day % 7
            return ["date": String(format: "2026-12-%02d", day), "expectedArrivals": day == 9 ? 12 : 2, "coveredArrivals": day == 9 ? 11 : covered[kind], "spotterArrivals": day == 9 ? 0 : covered[kind] + spotter[kind], "driverArrivals": day == 9 ? 0 : covered[kind] + driver[kind],
                    "expectedDepartures": 1, "coveredDepartures": day < 23 ? 1 : 0, "spotterDepartures": 0, "driverDepartures": 0]
        }
        return ["daily": daily, "canMarkFlights": true, "records": [["date": "2026-12-08", "flightNo": "SQ12", "movement": "arrival", "completedAt": now, "submitTiming": ["delayMinutes": 400]]],
                "extraFlights": [["date": "2026-12-12", "type": "arrival", "flightNo": "SQ14", "time": "07:30"]]]
    }

    static func reply(_ path: String) -> Any? {
        if let report = DemoReports.reply(path) { return report }
        switch path {
        case "/auth-api/status": return ["verified": true]
        case "/__/firebase/init.json": return ["apiKey": "demo"]
        case "/v2/passwordPolicy": return ["enforcementState": "ENFORCE", "customStrengthOptions": ["minPasswordLength": 8, "containsLowercaseCharacter": true, "containsNumericCharacter": true]]
        case "/account-mode-api": return ["qaOnly": false]
        case "/profile-api":
            return ["state": "ready", "revision": 1, "profile": employee.merging(["nickname": "Demo", "position": "Lead", "companyEmail": "demo.employee@company-example.com", "email": "", "phone": "(310) 555-0100"]) { $1 }]
        case "/profile-api/workspace": return ["accounts": [scope, ["station": "LAX", "account": "EK"]], "main": scope]
        case "/has-report-api/context": return ["canChecklist": true, "canEpn": true, "canDashboard": true, "permissions": Dictionary(uniqueKeysWithValues: ReportKind.allCases.map { ($0.rawValue, true) })]
        case "/has-report-api/checklist":
            return ["categories": [["name": "SAFETY", "items": [
                ["id": "emergency-notification", "title": "Emergency Notification Procedure", "version": "v 012025", "format": "pdf"],
                ["id": "bomb-threat", "title": "Bomb Threat Checklist", "version": "v3.0", "format": "pdf"],
                ["id": "incident-occurrence", "title": "Incident / Occurrence Report Package", "version": "v 012025", "format": "pdf"]]]]]
        case "/has-report-api/checklist/emergency-notification/content":
            return ["revision": 1, "canEdit": true, "scope": scope, "values": [String: String](), "directory": [["name": "Demo Regional", "position": "Regional Manager"]],
                    "contacts": ["call1Phone": "310-555-0100", "call2Name": "Demo Manager", "call2Phone": "310-555-0101", "call3Name": "Demo Client", "call3Phone": "310-555-0102", "call4Name": "Demo Regional", "call4Phone": "310-555-0103",
                                 "call5Name": "Demo Safety", "call5Phone": "310-555-0104", "call6Name": "Demo Operations", "call6Phone": "310-555-0105", "call7Name": "Demo HR", "call7Phone": "310-555-0106"]]
        case "/navigation-api/access": return ["hr": ["status": 200, "body": ["access": ["canViewAccount": true, "isServerOwner": true]]], "organization": ["status": 200, "body": ["canAccess": true]], "employee": ["status": 200, "body": ["canAccess": true]], "qa": ["status": 200, "body": ["canView": true, "canViewFlightSchedule": true]]]
        case "/notification-api/messages": return ["messages": [["id": "m1", "title": "Demo reminder", "body": "Weekly report is due today.", "at": now]]]
        case "/employee-admin-api/organization":
            let team = [("E10", "Nora North", "General Manager", ""), ("E1", "Demo Employee", "Business Manager", "E10"), ("E7", "Sky Supervisor", "Supervisor", "E1"), ("E5", "Alex Sample", "Agent", "team:LAX:SQ:Supervisor"), ("E6", "Sam Sample", "Lead", "team:LAX:SQ:Supervisor")]
            return ["revision": 4, "accounts": [scope.merging(["employeeCount": 5]) { $1 }, ["station": "LAX", "account": "EK", "employeeCount": 0], ["station": "SFO", "account": "SQ", "employeeCount": 1]],
                    "access": ["mode": "admin", "employeeId": "E1", "isServerOwner": true, "canManagePending": true, "deletableEmployeeIds": ["E5", "E6", "E7"], "profileEditableEmployeeIds": ["E1", "E5", "E6", "E7", "E10"]],
                    "employees": team.map { ["id": $0.0, "name": $0.1, "position": $0.2, "station": "LAX", "account": "SQ", "reportsTo": $0.3, "username": "demo@example.com", "companyEmail": "demo@example.com", "pbbId": "12345", "pbbExpiry": "2099-08-31"] }]
        case "/pbb-history-api": return ["entries": [["role": "driver", "at": now, "account": "SQ", "bridge": "L1", "operation": "arrival", "gate": "134", "flight": "SQ12"], ["role": "driver", "at": now, "account": "SQ", "bridge": "L2", "operation": "departure", "gate": "134", "flight": "SQ11"]]]
        case "/organization-api":
            var team: [(String, String, String, String)] = [("E10", "Nora North", "General Manager", ""), ("E1", "Demo Employee", "Business Manager", "E10"), ("E7", "Sky Supervisor", "Supervisor", "E1"), ("E9", "Sunny Senior", "Senior Supervisor", "E1"), ("E8", "Second Supervisor", "Supervisor", ""), ("E5", "Alex Sample", "Lead", "E7"), ("E6", "Robin Sample", "Lead", "E7"), ("E2", "Sam Sample", "Agent", "E7"), ("E3", "Kim Sample", "Agent", "E7")]
            for number in 20..<37 { team.append(("E\(number)", "Person \(number) Sample", "Agent", "E7")) }
            return ["accounts": [scope, ["station": "LAX", "account": "EK"]], "access": ["employeeId": "E1"], "employees": team.map { colleague($0.0, $0.1, $0.2, $0.3) }]
        case "/employee-admin-api/pbb":
            return ["revision": 1, "canViewMsc": true, "employees": [
                ["id": "E5", "name": "Alex Sample", "position": "Lead", "station": "LAX", "account": "SQ", "pbbId": "12345", "pbbExpiry": "2099-08-31", "pbbMscId": "67890", "pbbMscExpiry": "2099-03-30", "canEdit": true],
                ["id": "E7", "name": "Sky Supervisor", "position": "Supervisor", "station": "LAX", "account": "SQ", "pbbId": "22222", "pbbExpiry": "2020-01-31", "canEdit": true],
                ["id": "E8", "name": "Sam Sample", "position": "Agent", "station": "LAX", "account": "SQ"]]]
        case "/employee-api/people":
            return ["people": [["id": "E5", "name": "Alex Sample", "position": "Agent", "station": "LAX", "account": "SQ"], ["id": "E7", "name": "Sky Supervisor", "position": "Supervisor", "station": "LAX", "account": "SQ"]]]
        case "/has-pbb-api/dashboard":
            let one: [String: Any] = ["station": "LAX", "account": "SQ", "expectedFlights": 40, "coveredFlights": 30, "spotterPartialFlights": 4, "driverPartialFlights": 2, "untimelyCovered": 3]
            if argument == "ops" {
                let month = ReportStore.thisMonth, parts: [String: Any] = ["station": "LAX", "account": "OPS", "expectedFlights": 6, "coveredFlights": 4, "spotterPartialFlights": 0, "driverPartialFlights": 0, "untimelyCovered": 1]
                let base: [String: Any] = ["id": "o1", "account": "OPS", "airline": "BR", "date": month + "-01", "flightNo": "BR12", "movement": "arrival", "gate": "152", "bridge": "L1", "completedAt": now, "pdfAvailable": true, "pdfPart": "driver", "operators": ["driver": "Demo Employee"], "signedAt": ["driver": now], "otherRoles": ["spotter": "LAX/BR"]]
                return ["station": "LAX", "account": "OPS", "start": month + "-01", "byScope": [parts], "daily": [["date": month + "-01"], ["date": month + "-02"]], "offFlights": [Any](), "extraFlights": [Any](),
                        "accountFlights": [["type": "arrival", "account": "BR", "flightNo": "BR12", "time": "18:40", "aircraftType": "B777-300ER", "days": [1, 2, 3, 4, 5, 6, 7]]], "records": [base, base.merging(["id": "o2", "airline": "EK", "flightNo": "EK215", "outsideDuty": true]) { $1 }]]
            }
            let record: [String: Any] = ["id": "r1", "date": "2026-12-22", "flightNo": "SQ12", "movement": "arrival", "gate": "152", "bridge": "L1", "completedAt": now, "pdfAvailable": true, "pdfPart": "full", "operators": ["driver": "Demo Employee", "spotter": "Alex Sample"], "signedAt": ["driver": now, "spotter": now]]
            return argument == "qa" ? ["station": "ALL", "account": "ALL", "byScope": [one, one.merging(["station": "SFO", "coveredFlights": 38, "untimelyCovered": 0]) { $1 }]]
                : argument == "home" ? calendar.merging(["accountFlights": [["type": "arrival", "flightNo": "SQ12", "time": "19:10", "days": [1, 2, 3, 4, 5, 6, 7]]]]) { $1 }
                : ["station": "LAX", "account": "SQ", "byScope": [one], "canEditFlights": true, "records": [record], "accountFlights": [["type": "arrival", "flightNo": "SQ12", "time": "19:10", "aircraftType": "A350-900", "days": [1, 2, 3, 4, 5, 6, 7]]]]
        case "/has-pbb-api/dashboard/ops-duty":
            let flight: [String: Any] = ["account": "BR", "type": "arrival", "flightNo": "BR12", "time": "18:40"]
            return ["revision": 1, "accounts": ["BR", "CI", "QF"], "flights": [flight, flight.merging(["type": "departure", "flightNo": "BR11", "time": "00:20"]) { $1 }, flight.merging(["type": "departure", "flightNo": "BR15", "time": "12:10"]) { $1 }],
                    "rules": [["account": "BR", "type": "arrival", "role": "driver", "flights": NSNull()], ["account": "BR", "type": "departure", "role": "driver", "flights": ["BR11"]]]]
        case "/has-pbb-api/dashboard/flight-days":
            let month = ReportStore.thisMonth, daily: [String: Any] = ["type": "arrival", "flightNo": "SQ12", "time": "19:10", "aircraftType": "A350-900", "days": [1, 2, 3, 4, 5, 6, 7]]
            return ["today": AccountStatistics.today, "canMarkFlights": true, "accountFlights": [daily, daily.merging(["type": "departure", "flightNo": "SQ11", "time": "21:45"]) { $1 }], "aircraftTypes": ["A350-900", "B777-300ER"],
                    "offFlights": [["date": month + "-02", "type": "departure", "flightNo": "SQ11", "reason": "cancelled", "by": "Demo Employee"]],
                    "extraFlights": [["date": month + "-02", "type": "arrival", "flightNo": "SQ14", "time": "07:30", "by": "Demo Employee"]],
                    "dayAircraft": [["date": month + "-02", "type": "arrival", "flightNo": "SQ12", "aircraftType": "B777-300ER", "by": "Demo Employee"]]]
        case "/has-pbb-api/dashboard/config":
            return ["revision": 1, "pairs": [["id": "p1", "station": "LAX", "account": "SQ", "inbound": ["flightNo": "SQ12", "time": "19:10", "aircraftType": "A350-900", "days": [1, 2, 3, 4, 5, 6, 7]], "outbound": ["flightNo": "SQ11", "time": "21:45", "aircraftType": "A350-900", "days": [1, 3, 5]]]]]
        case "/has-pbb-api/dashboard/qa-flight-schedule":
            return ["stations": ["LAX"], "flights": [["station": "LAX", "account": "SQ", "type": "departure", "flightNo": "SQ11", "time": "21:45", "aircraftType": "A350-900", "days": [1, 3, 5]]], "unconfigured": [["station": "LAX", "account": "EK"]]]
        case "/admin-accounts-api": return ["showAudit": true, "accounts": accounts]
        case "/admin-accounts-api/u5": return ["records": [["status": "complete", "actor": "Demo Employee", "requestedBy": "Sky Supervisor", "requestedAt": now, "createdAt": now, "welcomeStatus": "sent", "welcomeSentAt": now]]]
        case "/employee-security-api/capabilities/E5": return ["resetPassword": true, "resetPasskey": true, "singleLogin": ["enabled": false, "emailVerified": true, "password": ["status": "none"]]]
        case "/personal-access-api":
            return ["registryVersion": "1", "canManageRoles": true, "roles": ["Agent", "Lead", "Supervisor"], "accounts": [scope, ["station": "SFO", "account": "SQ"]], "features": features,
                    "employees": [["id": "E5", "name": "Alex Sample", "position": "Agent", "station": "LAX", "account": "SQ"]]]
        case "/personal-access-api/employee/E5":
            return ["id": "E5", "kind": "employee", "name": "Alex Sample", "position": "Agent", "main": scope, "accounts": [scope], "inheritedAccounts": [scope], "revision": 1,
                    "roleDefaults": ["pbb.access": true, "request.newAccess": true], "rules": [scope.merging(["feature": "pbb.dashboard", "effect": "allow"]) { $1 }]]
        case "/personal-access-api/employee/E5/audit": return ["events": [Any]()]
        case "/notification-admin-api/context":
            return ["access": ["level": "station", "station": "LAX", "account": "SQ"], "accounts": [scope], "positions": ["Agent", "Lead", "Supervisor"],
                    "catalog": [["key": "a", "label": "Approval requests", "description": "A request waits for this person."], ["key": "b", "label": "PBB reminders", "description": "An unfinished Jet Bridge checklist."]]]
        case "/notification-admin-api":
            return ["revision": 1, "inherited": [Any](), "reminders": [Any](), "settings": ["a": ["enabled": true, "positions": ["Supervisor"]], "b": ["enabled": false, "positions": [String]()]]]
        case "/new-access-api":
            let fields = ["name": "Alex Sample", "position": "Agent", "eid": "0002", "email": "alex@example.com", "station": "LAX", "account": "SQ"]
            return ["canCreate": true, "canManageRequests": true, "employee": employee, "requests": [
                ["id": "n1", "title": "LAX/SQ Request New Access", "status": "pending", "revision": 1, "canReview": true, "employee": employee, "fields": fields, "updatedAt": now, "history": [Any](), "approvals": [Any]()],
                ["id": "n2", "title": "LAX/SQ Request New Access", "status": "completed", "revision": 3, "employee": employee, "fields": fields, "updatedAt": now, "history": [Any](), "approvals": [["employeeId": "E1", "action": "approve"]]]]]
        case "/new-access-api/n9": return reviewed
        case "/new-access-api/n10": return finished
        case "/new-access-api/check-account": return ["exists": false]
        case "/employee-admin-api/pending":
            return ["revision": 1, "accounts": [scope], "positions": ["Agent", "Lead", "Supervisor"], "employees": [["id": "E5", "name": "Alex Sample", "position": "Agent", "station": "LAX", "account": "SQ"]], "pending": [Any]()]
        case "/employee-admin-api/pending/managers":
            return ["defaultReportsTo": "E7", "managers": [["id": "E7", "name": "Sky Supervisor", "position": "Supervisor"], ["id": "E8", "name": "Dana Duty", "position": "Duty Manager"]]]
        case "/account-recovery-api": return ["requests": [["id": "a1", "reference": "HAS-DEMO", "status": "pending", "revision": 1, "canReview": true, "employee": ["name": "Sam Sample", "station": "LAX", "account": "SQ"], "fields": ["name": "Sam Sample", "issue": "Lost passkey"], "updatedAt": now]]]
        case "/has-pbb-api/context": return context
        case "/has-pbb-api/records": return step == "pbb" ? [Any]() : step == "gate" ? ["L1", "L2"].map(signed) : [record]
        case "/has-pbb-api/records/r1": return record
        default: return nil
        }
    }
}

extension PBBQuestions {
    static let bundled: [PBBItem] = Bundle.main.url(forResource: "has-pbb-data", withExtension: "js", subdirectory: "Site")
        .flatMap { try? Data(contentsOf: $0) }.flatMap(parse) ?? []
}

/// Pages that sit deeper than one tap, opened directly for their screenshot.
struct DemoPage: View {
    static let names = ["log", "month", "notify", "newpassword", "config", "calendar", "tables", "existing", "crop", "level", "period", "permissions", "person", "account", "statistics", "rules", "hours", "modify", "day", "duties", "ops", "processing", "timeline", "newlogin"] + ReportKind.allCases.map(\.rawValue)
    var body: some View {
        NavigationStack {
            if let kind = ReportKind(rawValue: Demo.step) { ReportPage(kind: kind, context: JSON()) } else { switch Demo.step {
            case "log": DailyLog(state: JSON(DemoReports.recharge), path: "", query: "", entry: JSON(DemoReports.recharge).entries.list[0], day: 2) {}
            case "month": ScrollView { RechargeMonthTable(state: JSON(DemoReports.recharge), month: ReportStore.thisMonth, open: { _ in }, flights: { _, _ in }, role: { _, _ in }).padding(12) }.background(PageBackground())
            case "hours": ReportStatisticsView()
            case "newpassword": ChangePasswordView()
            case "notify": Color.clear.sheet(isPresented: .constant(true)) { NotificationQuestion() }
            case "duties": OpsDutiesForm {}
            case "processing": RequestDetail(entry: RequestEntry(kind: .access, record: JSON(Demo.reviewed))) {}
            case "timeline": RequestDetail(entry: RequestEntry(kind: .access, record: JSON(Demo.finished))) {}
            case "newlogin": AccountForm(data: JSON(Demo.reply("/employee-admin-api/pending")), user: nil, request: JSON(Demo.reviewed)) {}
            case "ops": CoverageView(qa: false)
            case "calendar": ScrollView { CoverageCalendar(reply: JSON(Demo.calendar), today: "2026-12-23", period: Period(start: "2026-12-01", end: "2026-12-31"), month: nil) { _ in }.padding(16) }.background(PageBackground())
            case "config", "modify": FlightConfigView(scope: Workspace(station: "LAX", account: "SQ"))
            case "day": DayFlightsView(station: "LAX", account: "SQ", date: ReportStore.thisMonth + "-02", data: JSON(Demo.reply("/has-pbb-api/dashboard/flight-days"))) { nil }
            case "permissions": PermissionEditor(catalog: JSON(Demo.reply("/personal-access-api")), path: "/employee/", id: "E5")
            case "period": PeriodPicker(period: .week) { _ in }
            case "person": PersonDemo()
            case "tables": ScrollView { CoverageTables(reply: JSON(Demo.tables), showDays: true, showAccounts: true).padding(16) }.background(PageBackground())
            case "existing": Form { ExistingAccounts(match: JSON(Demo.existing), identifier: "alex@example.com") }.wavePage()
            case "crop": PhotoCrop(image: UIImage(named: "PageWaves") ?? UIImage()) { _ in }
            case "level": InsertLevelForm(store: PeopleStore(), level: JSON(["target": "E5", "titles": ["Lead", "Supervisor"]]), below: "Alex Sample", manager: "Sky Supervisor") { _ in }
            case "account": AccountDetail(account: JSON(Demo.accounts[0]))
            case "statistics": StatisticsView(rows: Demo.accounts.map { JSON($0) })
            default: NotificationRulesView(context: JSON(Demo.reply("/notification-admin-api/context")))
            } }
        }
    }
}

private struct PersonDemo: View {
    @StateObject private var store = PeopleStore()
    var body: some View {
        Group { if store.rows != nil { PersonView(store: store, id: "E5", login: JSON(Demo.accounts[0]), catalog: JSON(Demo.reply("/personal-access-api"))) } else { ProgressView() } }
            .task { await store.load() }
    }
}

final class DemoServer: URLProtocol {
    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        guard let url = request.url else { return }
        let body = Demo.reply(url.path), data = body.flatMap { try? JSONSerialization.data(withJSONObject: $0) } ?? Data("{\"error\":\"Not in the demo\"}".utf8)
        client?.urlProtocol(self, didReceive: HTTPURLResponse(url: url, statusCode: body == nil ? 404 : 200, httpVersion: nil, headerFields: ["Content-Type": "application/json"])!, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}
#endif

/// Someone in the demo organization. E8 and E3 have the shown account as their 2nd, E2 as the 3rd.
private func colleague(_ id: String, _ name: String, _ position: String, _ manager: String) -> [String: Any] {
    let shown = ["station": "LAX", "account": "SQ"], other = ["station": "LAX", "account": "OH"]
    let extra: [[String: String]] = id == "E2" ? [other, shown] : ["E8", "E3"].contains(id) ? [shown] : []
    return ["id": id, "name": name, "nickname": id == "E1" ? "Demo" : id == "E2" ? "Sammy" : "", "position": position,
            "station": "LAX", "account": extra.isEmpty ? "SQ" : "EK", "reportsTo": manager, "additionalAccounts": extra]
}
