import Foundation

/// The rules of the website's permission editor (personal-access.js): what a role or employee may do in each account.
/// Views show it; this file only decides, so it can be checked without an iPhone.
struct PermissionFeature: Equatable {
    var key: String
    var label: String
    var group: String
    var description: String
    var requires: [String]
    var ownerOnly: Bool

    init(_ row: JSON) {
        key = row.key.text
        label = row.label.text
        group = row.group.text
        description = row.description.text
        requires = row.requires.list.map(\.text)
        ownerOnly = row.ownerOnly.bool
    }
    var title: String { group + " · " + label }
}

struct PermissionRule: Hashable {
    var scope: Workspace
    var feature: String
    var allow: Bool
}

struct PermissionDraft {
    /// The server's reply these edits start from.
    let state: JSON
    let features: [PermissionFeature]
    var accounts: [Workspace]
    var rules: [PermissionRule]

    init(state: JSON, features: [PermissionFeature]) {
        self.state = state
        self.features = features
        accounts = Self.scopes(state.accounts)
        rules = state.rules.list.map { PermissionRule(scope: Self.scope($0), feature: $0.feature.text, allow: $0.effect.text == "allow") }
    }

    static func scope(_ row: JSON) -> Workspace { Workspace(station: row.station.text, account: row.account.text) }
    static func scopes(_ rows: JSON) -> [Workspace] { rows.list.map(scope) }

    var isRole: Bool { state.kind.text == "role" }
    var main: Workspace { Self.scope(state.main) }
    var readOnlyReason: String { state.readOnlyReason.text }
    var locked: Bool { state.protected.bool || state.disabled.bool || !readOnlyReason.isEmpty }
    var delegated: Bool { state.delegated.bool }

    private var original: PermissionDraft { PermissionDraft(state: state, features: features) }
    var changed: Bool {
        if readOnlyReason.isEmpty, state.needsReview.bool { return true }
        return Set(accounts) != Set(Self.scopes(state.accounts)) || Set(rules) != Set(original.rules)
    }

    func rule(_ feature: String, _ scope: Workspace) -> PermissionRule? { rules.first { $0.feature == feature && $0.scope == scope } }

    func access(_ feature: String, _ scope: Workspace) -> (allowed: Bool, source: String) {
        guard accounts.contains(scope) else { return (false, "No account access") }
        if let rule = rule(feature, scope) { return (rule.allow, isRole ? "Role default" : rule.allow ? "Personal grant" : "Explicitly blocked") }
        return (Self.scopes(state.inheritedAccounts).contains(scope) && state.roleDefaults[feature].bool, "Role default")
    }

    /// A manager can only hand out what they hold themselves in that account.
    func canChange(_ feature: String, _ scope: Workspace) -> Bool {
        guard !locked, features.first(where: { $0.key == feature })?.ownerOnly == false else { return false }
        guard delegated else { return true }
        for (key, value) in state.grantable.raw as? [String: Any] ?? [:] {
            let pair = (try? JSONSerialization.jsonObject(with: Data(key.utf8))) as? [String] ?? []
            if pair == [scope.station, scope.account] { return JSON(value).list.contains { $0.text == feature } }
        }
        return false
    }

    /// Allows (true), blocks (false) or returns to the role default (nil). Permissions that depend on each other move together.
    /// Returns false, changing nothing, when one of them is not this person's to give.
    mutating func set(_ keys: [String], _ allow: Bool?, in scope: Workspace) -> Bool {
        guard !locked else { return false }
        var chosen = Set(keys)
        if allow == true { for feature in features where chosen.contains(feature.key) { chosen.formUnion(feature.requires) } }
        else { for feature in features where !chosen.isDisjoint(with: feature.requires) { chosen.insert(feature.key) } }
        guard chosen.allSatisfy({ canChange($0, scope) }) else { return false }
        rules.removeAll { $0.scope == scope && chosen.contains($0.feature) }
        if let allow { rules += chosen.sorted().map { PermissionRule(scope: scope, feature: $0, allow: allow) } }
        return true
    }

    mutating func add(_ scope: Workspace) { if !accounts.contains(scope) { accounts.append(scope) } }
    mutating func remove(_ scope: Workspace) {
        accounts.removeAll { $0 == scope }
        rules.removeAll { $0.scope == scope }
    }

    /// What saving would change, in words.
    var summary: [String] {
        let before = original
        var lines: [String] = []
        if isRole {
            if !state.configured.bool { lines.append("Activate the Role defaults template.") }
            lines.append("Update defaults for every \(state.role.text) in their assigned accounts; retain all personal overrides.")
            for feature in features where before.access(feature.key, main).allowed != access(feature.key, main).allowed {
                lines.append((access(feature.key, main).allowed ? "Allow " : "Block ") + feature.title)
            }
            return lines
        }
        if state.needsReview.bool { lines.append("Confirm the employee’s current role and affiliation") }
        if !state.configured.bool { lines.append("Activate individual permissions for \(state.name.text) in the listed accounts") }
        for scope in accounts {
            if !before.accounts.contains(scope) { lines.append("Add account " + scope.label) }
            for feature in features {
                let next = access(feature.key, scope)
                if before.access(feature.key, scope).allowed != next.allowed || before.rule(feature.key, scope)?.allow != rule(feature.key, scope)?.allow {
                    lines.append((next.allowed ? "Allow " : "Block ") + feature.title + " · " + scope.label + " · " + next.source)
                }
            }
        }
        let current = state.currentAccounts.exists ? Self.scopes(state.currentAccounts) : before.accounts
        for scope in current where !accounts.contains(scope) { lines.append("Remove account \(scope.label) and all its permissions") }
        return lines
    }

    var grantsNothing: Bool { !accounts.contains { scope in features.contains { access($0.key, scope).allowed } } }

    func body(registryVersion: Any) -> [String: Any] {
        if isRole {
            return ["role": state.role.text, "revision": state.revision.int, "registryVersion": registryVersion,
                    "permissions": Dictionary(uniqueKeysWithValues: features.map { ($0.key, access($0.key, main).allowed) })]
        }
        return ["id": state.id, "revision": state.revision.int, "roleRevision": state.roleRevision.int, "employeeVersion": state.employeeVersion.raw ?? "", "registryVersion": registryVersion,
                "accounts": accounts.map { ["station": $0.station, "account": $0.account] },
                "rules": rules.map { ["station": $0.scope.station, "account": $0.scope.account, "feature": $0.feature, "effect": $0.allow ? "allow" : "deny"] }]
    }
}

/// Which pages the website hides while the owner looks at it as another role (home-role-preview.js).
struct RolePreview {
    var role: JSON
    /// Page access rules by page: "home", "has-form", "qa", "qa-flight-schedule", "has-pbb-dashboard".
    var rules: [String: JSON]

    var name: String { role.role.text }
    private var frontline: Bool { ["Agent", "Lead"].contains(name) }

    func page(_ key: String) -> Bool { !(rules[key]?.restricted.bool ?? false) || rules[key]?.roles.list.contains { $0.text == name } == true }
    func account(_ scope: Workspace?) -> Bool {
        guard role.accountAccess.mode.text == "selected" else { return true }
        return role.accountAccess.accounts.list.contains { $0.station.text == scope?.station && $0.account.text == scope?.account }
    }
    private func permits(_ key: String) -> Bool { role.permissions[key].bool }
    private func hides(_ key: String) -> Bool { role.permissions[key].exists && !permits(key) }

    func pbb(_ scope: Workspace?) -> Bool { account(scope) && !hides("home.pbb") }
    func request(_ scope: Workspace?) -> Bool { account(scope) && role.canViewForm.bool && page("has-form") && !frontline }
    func checklist(_ scope: Workspace?) -> Bool { account(scope) && permits("checklist.supervisor") }
    /// One report form, or any of them.
    func report(_ kind: String?, _ scope: Workspace?) -> Bool {
        guard account(scope) else { return false }
        if let kind { return !hides("report." + kind) }
        let known = (role.permissions.raw as? [String: Any] ?? [:]).keys.filter { $0.hasPrefix("report.") }
        return known.isEmpty || known.contains(where: permits)
    }
    var admin: Bool { !frontline && !hides("admin.access") && (permits("admin.access") || ["Supervisor", "Business Manager"].contains(name)) }
    var qa: Bool { !frontline && page("qa") }
    var schedule: Bool { !frontline && page("qa-flight-schedule") }
    var dashboard: Bool { page("has-pbb-dashboard") }
}
