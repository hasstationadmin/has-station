import SwiftUI
import JavaScriptCore

/// The website's own reporting rules (organization-model.js) for one person. The server checks every change again.
private enum PeopleRules {
    private static let context: JSContext? = {
        guard let context = JSContext() else { return nil }
        for name in ["employee-positions", "employee-account-groups", "organization-model"] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "js", subdirectory: "Site"), let source = try? String(contentsOf: url, encoding: .utf8) else { return nil }
            context.evaluateScript(source)
        }
        context.evaluateScript("""
        const model = organizationModel, positions = employeePositions;
        let data = { employees: [], access: {} };
        function keep(text) { data = JSON.parse(text); }
        const membershipsOf = row => row.stationOnly ? (row.workspaceStations || [row.station]).map(station => ({ station, account: '' })) : [{ station: row.station, account: row.account }, ...(row.additionalAccounts || [])];
        function form(id, scopeText, title) {
          const row = data.employees.find(value => value.id === id), access = data.access || {};
          if (!row) return '{}';
          const scope = scopeText ? JSON.parse(scopeText) : membershipsOf(row)[0];
          const rows = model.forWorkspace(data.employees, scope), shown = rows.find(value => value.id === id), scoped = { ...access, ...scope };
          const secondary = shown.membershipSlot > 0, editable = model.canEdit(shown, scoped, rows);
          const inList = list => !list || list.includes(id);
          const profile = editable && !secondary && inList(access.profileEditableEmployeeIds);
          const mine = !access.pbbOnly && !access.readOnly && id === access.employeeId && positions.canEditOwnPbb(row.position);
          const position = title || positions.normalize(row.position), candidate = { ...shown, position };
          const others = rows.map(value => value.id === id ? candidate : value).filter(value => !value.accountDisabled);
          const managers = model.managersFor(candidate, scoped, others).map(value => ({ id: value.id, name: value.name || value.nickname || 'Vacant', position: value.position, station: value.station, account: value.account }));
          const present = rows.find(value => value.id === shown.reportsTo);
          if (shown.reportsTo && position === positions.normalize(shown.position) && !managers.some(value => value.id === shown.reportsTo)) managers.unshift({ id: shown.reportsTo, name: present ? present.name || 'Vacant' : 'Manager outside this view', position: present ? present.position : '', station: present ? present.station : '', account: present ? present.account : '' });
          const reports = rows.filter(value => model.reportingManagers(value, rows).some(manager => manager.id === id)).map(value => ({ id: value.id, name: value.name || value.nickname || 'Vacant', position: value.position }));
          const mayMerge = access.mode === 'admin' && access.canManagePending && !row.createdForOrganization && !row.isInserted && !row.isAdministrator && !row.isServerOwner && id !== access.employeeId;
          const vacant = !!row.createdForOrganization && !String(row.name || '').trim();
          // A level goes above one person, or above a whole team of the same title, as on the website's chart.
          const target = model.teamTitles.includes(positions.normalize(row.position)) ? model.memberTeam(row) : id;
          const levels = title || secondary || access.pbbOnly || access.readOnly ? [] : positions.selectablePositions.filter(value => { try { model.insertionPlan(target, value, 'New employee', access, data.employees); return true; } catch { return false; } });
          let removable = false;
          if (row.isInserted) try { model.removalPlan(id, access, data.employees); removable = true; } catch {}
          return JSON.stringify({
            level: { target, titles: levels, team: target !== id }, removable, placeholder: !!row.createdForOrganization,
            memberships: membershipsOf(row), secondary, admin: access.mode === 'admin', profile, reporting: editable && inList(access.profileEditableEmployeeIds),
            pbb: access.pbbOnly ? (access.pbbEditableEmployeeIds || []).includes(id) : profile || mine,
            titles: [...new Set([positions.normalize(row.position), ...model.titlesFor(row, access, data.employees)])], managers, reports, reportsTo: shown.reportsTo || '', vacant,
            stationTitle: ['Regional Manager', 'General Manager', 'Interim General Manager', 'Airport Manager', 'Airport Operations Manager', 'Safety Advocate'].includes(position),
            canDelete: (access.deletableEmployeeIds || []).includes(id), mayMerge: !!mayMerge,
            mergeable: mayMerge ? data.employees.filter(value => value.id !== id && !value.createdForOrganization && String(value.name || '').trim() && !value.isAdministrator && !value.isServerOwner && value.id !== access.employeeId).map(value => value.id) : [],
            assignable: vacant && editable ? data.employees.filter(value => value.id !== id && !value.createdForOrganization && model.assignable(value, access, data.employees)).map(value => value.id) : []
          });
        }
        function check(id, text) {
          try {
            const row = data.employees.find(value => value.id === id), access = data.access, next = { ...row, ...JSON.parse(text) };
            const moving = !next.stationOnly && !row.stationOnly && !model.sameScope(next, row), titleChanged = positions.normalize(next.position) !== positions.normalize(row.position) || !model.sameScope(next, row);
            if (moving) { model.mainAccountPlan(id, next, access, data.employees, 'new-vacancy'); return ''; }
            const rows = data.employees.map(value => value.id === id ? next : value);
            if (titleChanged || (next.reportsTo || '') !== (row.reportsTo || '')) model.validateLine(next, next.reportsTo, rows);
            if (titleChanged) for (const child of data.employees.filter(value => model.reportingManagers(value, data.employees).some(manager => manager.id === id))) model.validateLine(child, child.reportsTo, rows);
            return '';
          } catch (error) { return error.message; }
        }
        """)
        return context
    }()

    static func keep(_ data: JSON) {
        guard let raw = data.raw, let text = try? JSONSerialization.data(withJSONObject: raw) else { return }
        context?.objectForKeyedSubscript("keep")?.call(withArguments: [String(decoding: text, as: UTF8.self)])
    }

    static func form(_ id: String, scope: Workspace?, title: String) -> JSON {
        let place = scope.flatMap { try? JSONEncoder().encode($0) }.map { String(decoding: $0, as: UTF8.self) } ?? ""
        guard let text = context?.objectForKeyedSubscript("form")?.call(withArguments: [id, place, title])?.toString() else { return JSON() }
        return JSON(try? JSONSerialization.jsonObject(with: Data(text.utf8)))
    }

    /// Why these changes cannot be saved; empty when they can.
    static func check(_ id: String, _ changes: [String: Any]) -> String {
        guard let text = try? JSONSerialization.data(withJSONObject: changes) else { return "" }
        return context?.objectForKeyedSubscript("check")?.call(withArguments: [id, String(decoding: text, as: UTF8.self)])?.toString() ?? ""
    }
}

/// The employees and accounts this person manages, shared by the list and the profiles opened from it.
@MainActor final class PeopleStore: ObservableObject {
    static let root = "/employee-admin-api/organization"
    @Published private(set) var data = JSON()
    /// Sign-in accounts, and employees without one.
    @Published private(set) var rows: [JSON]?
    @Published private(set) var owner = false
    @Published var problem = ""

    var access: JSON { data.access }
    var accounts: [Workspace] { data.accounts.list.map { Workspace(station: $0.station.text, account: $0.account.text) } }
    var isAdmin: Bool { access.mode.text == "admin" }
    func person(_ id: String) -> JSON { data.employees.list.first { $0.id == id } ?? JSON() }

    func load(refresh: Bool = false) async {
        do {
            async let organization = API.shared.load(Self.root + "?summary=1")
            async let logins = API.shared.load("/admin-accounts-api?summary=1" + (refresh ? "&refresh=1" : ""))
            let (first, second) = try await (organization, logins)
            keep(first)
            owner = second.showAudit.bool
            rows = (second.accounts.list + second.withoutLogin.list).sorted { $0.name.text.localizedCaseInsensitiveCompare($1.name.text) == .orderedAscending }
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    /// Saves a change. If someone else saved in the meantime, it is sent once more on the latest version, as the website does.
    @discardableResult func save(_ path: String, _ body: [String: Any]) async throws -> JSON {
        let revision = data.revision.int
        let reply: JSON
        do { reply = try await API.shared.load(path, body: body.merging(["revision": revision]) { $1 }) }
        catch let error as APIError where error.status == 409 {
            let latest = try await API.shared.load(Self.root + "?summary=1")
            guard latest.revision.int != revision else { throw error }
            reply = try await API.shared.load(path, body: body.merging(["revision": latest.revision.int]) { $1 })
        }
        if path.hasPrefix(Self.root), reply.employees.exists { keep(reply) } else { keep(try await API.shared.load(Self.root + "?summary=1")) }
        return reply
    }

    private func keep(_ latest: JSON) {
        data = latest
        PeopleRules.keep(latest)
    }
}

/// The website's People & Access page: who works where, their profile, reporting line, PBB settings, permissions and PBB history.
/// Sign-in records and login support are on the Admin page.
struct PeopleAccessView: View {
    @StateObject private var store = PeopleStore()
    @State private var catalog: JSON?
    @State private var query = ""
    @State private var station = ""
    @State private var account = ""
    @State private var state = LoginState.all
    @State private var adding = false
    @State private var deleting = false
    @State private var busy = false
    @State private var problem = ""
    @State private var message = ""

    private enum LoginState: String, CaseIterable { case all = "Any status", noAccount = "No login account", neverSignedIn = "No recorded login", unverified = "Email not verified", noPasskey = "No passkey", disabled = "Disabled / removed" }

    private var stations: [String] { Array(Set(store.accounts.map(\.station))).sorted() }

    private func belongs(_ row: JSON) -> Bool {
        if station.isEmpty { return true }
        if row.stationOnly.bool { return row.station.text == station || row.workspaceStations.list.contains { $0.text == station } }
        return ([row] + row.additionalAccounts.list).contains { $0.station.text == station && (account.isEmpty || $0.account.text == account) }
    }

    private func matches(_ row: JSON) -> Bool {
        let none = row.noLoginAccount.bool
        switch state {
        case .all: return true
        case .noAccount: return none
        case .neverSignedIn: return !none && !row.lastHasLogin.exists
        case .unverified: return !none && !row.emailVerified.bool
        case .noPasskey: return !none && row.passkeyCount.int == 0
        case .disabled: return row.disabled.bool || row.missingAccount.bool
        }
    }

    private var shown: [JSON] {
        let words = query.lowercased().split(separator: " ")
        return (store.rows ?? []).filter { row in
            let text = JSON.joined(row.name, row.nickname, row.email, row.position, row.station, row.account, by: " ").lowercased()
            return belongs(row) && matches(row) && words.allSatisfy { text.contains($0) }
        }
    }

    var body: some View {
        let people = shown
        List {
            if !store.problem.isEmpty { LoadProblem(text: store.problem) { Task { await store.load() } } }
            if store.rows != nil {
                if !store.access.pbbOnly.bool { actions }
                filters
                Section {
                    ForEach(Array(people.enumerated()), id: \.offset) { _, row in line(row) }
                    if people.isEmpty { Text("No employees match.").foregroundColor(.muted) }
                } header: { Text("\(people.count) employee\(people.count == 1 ? "" : "s")") }
            }
        }
        .wavePage()
        .disabled(busy)
        .overlay { if store.rows == nil, store.problem.isEmpty { ProgressView() } }
        .searchBox($query, "Name, email or title")
        .navigationTitle("People & Access")
        .refreshable { await store.load(refresh: true) }
        .task { if store.rows == nil { await store.load() } }
        .task { if catalog == nil { catalog = try? await API.shared.load("/personal-access-api") } }
        .sheet(isPresented: $adding) { NavigationStack { NewAccountForm(store: store) { message = $0 + " added." } } }
        .confirmationDialog("Delete \(station) / \(account)?", isPresented: $deleting, titleVisibility: .visible) {
            Button("Delete account", role: .destructive) { Task { await deleteAccount() } }
        } message: { Text(deletionNote) }
    }

    @ViewBuilder private var actions: some View {
        Section {
            if store.owner { NavigationLink { PendingView() } label: { Label("Create employee account", systemImage: "person.badge.plus") } }
            if let catalog { NavigationLink { PermissionsView(catalog: catalog) } label: { Label("Employee permissions", systemImage: "lock.shield") } }
            NavigationLink { OrganizationView() } label: { Label("Organization", systemImage: "person.3.fill") }
            if store.isAdmin { Button { message = ""; adding = true } label: { Label("Add station / account", systemImage: "plus.circle") } }
        }
        // The owner has these on the Admin page.
        if !store.owner { NotificationLinks() }
    }

    private var filters: some View {
        Section {
            Picker("Station", selection: Binding(get: { station }, set: { station = $0; account = ""; message = ""; problem = "" })) {
                Text("All stations").tag("")
                ForEach(stations, id: \.self) { Text($0).tag($0) }
            }
            if !station.isEmpty {
                Picker("Account", selection: $account) {
                    Text("All accounts").tag("")
                    ForEach(store.data.accounts.list.filter { $0.station.text == station }.map { $0 }, id: \.account.text) { row in
                        Text("\(row.account.text) (\(row.employeeCount.int))").tag(row.account.text)
                    }
                }
            }
            if store.owner { Picker("Status", selection: $state) { ForEach(LoginState.allCases, id: \.self) { Text($0.rawValue).tag($0) } } }
            if store.isAdmin, !account.isEmpty, station != "HQ" { Button("Delete \(station) / \(account)", role: .destructive) { deleting = true } }
            if !problem.isEmpty { Notice(text: problem, error: true) }
            if !message.isEmpty { Notice(text: message) }
        }
    }

    @ViewBuilder private func line(_ row: JSON) -> some View {
        let id = row.employeeId.text
        if id.isEmpty {
            // A login that belongs to no employee yet; it is linked under Create employee account.
            summary(row)
        } else {
            NavigationLink { PersonView(store: store, id: id, login: row, catalog: catalog) } label: { summary(row) }
        }
    }

    private func summary(_ row: JSON) -> some View {
        HStack(spacing: 12) {
            Avatar(profile: Profile(name: JSON.first(row.name, row.email), avatar: ""), size: 42)
            VStack(alignment: .leading, spacing: 2) {
                Text(JSON.first(row.name, row.email)).font(.headline).foregroundColor(.navy)
                Text(JSON.joined(row.position, row.station, row.account, by: " · ")).font(.subheadline).foregroundColor(.muted)
                if store.owner { Text(status(row)).font(.footnote).foregroundColor(row.disabled.bool || row.missingAccount.bool || row.noLoginAccount.bool ? .amber : .muted) }
            }
        }
    }

    private func status(_ row: JSON) -> String {
        if row.noLoginAccount.bool { return "No login account" }
        if row.missingAccount.bool { return "Login removed" }
        if row.disabled.bool { return "Disabled" }
        return [row.lastHasLogin.exists ? "Signed in" : "No recorded login", row.emailVerified.bool ? "Verified" : "Not verified", row.passkeyCount.int > 0 ? "Passkey" : "No passkey"].joined(separator: " · ")
    }

    private var deletionNote: String {
        let others = store.data.employees.list.filter { row in row.additionalAccounts.list.contains { $0.station.text == station && $0.account.text == account } }.map(\.name.text).filter { !$0.isEmpty }
        return others.isEmpty ? "Employees with this Main account must be moved first." : "It will also be removed as a 2nd or 3rd account from: \(others.joined(separator: ", "))."
    }

    private func deleteAccount() async {
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do {
            try await store.save("/employee-admin-api/accounts/delete", ["station": station, "account": account])
            message = "\(station) / \(account) deleted."
            account = ""
            await store.load()
        } catch { problem = error.localizedDescription }
    }
}

private struct NewAccountForm: View {
    @Environment(\.dismiss) private var dismiss
    var store: PeopleStore
    var added: (String) -> Void
    @State private var station = ""
    @State private var account = ""
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        Form {
            Section {
                TextField("Station, for example LAX", text: $station)
                TextField("Account, for example SQ", text: $account)
            }
            .textInputAutocapitalization(.characters).autocorrectionDisabled()
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Add account").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Add") { Task { await save() } }.disabled(busy || tidy(station).isEmpty || tidy(account).isEmpty) }
        }
    }

    private func tidy(_ text: String) -> String { text.trimmingCharacters(in: .whitespaces).uppercased() }

    private func save() async {
        busy = true
        defer { busy = false }
        do {
            try await store.save("/employee-admin-api/accounts", ["station": tidy(station), "account": tidy(account)])
            added(tidy(station) + " / " + tidy(account))
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - One employee

struct PersonView: View {
    private enum Part: String, CaseIterable { case profile = "Profile", pbb = "PBB", history = "PBB history" }
    /// How the website records a completed training where no PBB ID is issued.
    private static let trainingID = "TRAINING-CONFIRMED", trainingExpiry = "9999-12-31"
    private static let texts = ["name", "nickname", "email", "companyEmail", "username"]
    private static let certificates = ["pbbId", "pbbExpiry", "pbbMscId", "pbbMscExpiry"]

    @EnvironmentObject private var session: Session
    @Environment(\.dismiss) private var dismiss
    @ObservedObject var store: PeopleStore
    var id: String
    var login = JSON()
    var catalog: JSON?
    @State private var part = Part.profile
    @State private var rules = JSON()
    @State private var avatar = ""
    @State private var security = JSON()
    @State private var fields: [String: String] = [:]
    @State private var title = ""
    @State private var manager = ""
    /// The account whose reporting line is shown; nil is the Main account.
    @State private var scope: Workspace?
    @State private var slots: [Workspace?] = [nil, nil, nil]
    @State private var stations: Set<String> = []
    @State private var problem = ""
    @State private var message = ""
    @State private var busy = false
    @State private var needsPasskey = false
    @State private var picking = false
    @State private var target: JSON?
    @State private var deleting = false
    @State private var askReset = false
    @State private var inserting = false
    @State private var removingLevel = false
    @State private var authorization: JSON?

    private var person: JSON { store.person(id) }
    private var pbbOnly: Bool { store.access.pbbOnly.bool }
    private var savedStations: Set<String> {
        let saved = person.workspaceStations.list.map(\.text)
        return Set(saved.isEmpty ? ([person] + person.additionalAccounts.list).map(\.station.text) : saved)
    }
    private var savedSlots: [Workspace?] {
        let all = [Workspace(station: person.station.text, account: person.stationOnly.bool ? "" : person.account.text)] + person.additionalAccounts.list.map { Workspace(station: $0.station.text, account: $0.account.text) }
        return (0..<3).map { $0 < all.count ? all[$0] : nil }
    }

    var body: some View {
        Form {
            if person.exists {
                heading
                if !pbbOnly { Picker("Section", selection: $part) { ForEach(Part.allCases, id: \.self) { Text($0.rawValue).tag($0) } }.pickerStyle(.segmented) }
                notes
                switch pbbOnly ? .pbb : part {
                case .profile: profile
                case .pbb: certificates
                case .history: PBBHistorySection(employee: id)
                }
            } else { Text("This employee is no longer in your list.").foregroundColor(.muted) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Employee profile").navigationBarTitleDisplayMode(.inline)
        .task { await start() }
        .sheet(isPresented: $picking) { picker }
        .sheet(isPresented: $inserting) { NavigationStack { InsertLevelForm(store: store, level: rules.level, below: rules.level.team.bool ? "all \(person.position.text)s" : person.name.text, manager: managerName) { show(); message = $0 + " added above in the reporting line." } } }
        .sheet(isPresented: Binding(get: { authorization != nil }, set: { if !$0 { authorization = nil } })) {
            NavigationStack { PasskeyResetForm(employee: id, state: authorization ?? JSON()) { message = "Passkey setup authorized. Ask the employee to sign in with email and password and create a new passkey." } }
        }
        .confirmationDialog("Merge \(person.name.text) into \(target?.name.text ?? "")?", isPresented: Binding(get: { target != nil && rules.mayMerge.bool }, set: { if !$0 { target = nil } }), titleVisibility: .visible, presenting: target) { other in
            Button("Merge", role: .destructive) { Task { await merge(other) } }
        } message: { other in Text("The login, accounts and reports move to \(other.name.text). This cannot be undone.") }
    }

    private var heading: some View {
        Section {
            HStack(spacing: 14) {
                Avatar(profile: Profile(name: JSON.first(person.name, person.nickname), avatar: avatar), size: 60)
                VStack(alignment: .leading, spacing: 3) {
                    Text(rules.vacant.bool ? "Vacant position" : person.name.text).font(.title3.bold()).foregroundColor(.navy)
                    Text(JSON.joined(person.position, person.station, person.account, by: " · ")).font(.subheadline).foregroundColor(.muted)
                }
            }
            if let catalog, !pbbOnly, !rules.vacant.bool { NavigationLink { PermissionEditor(catalog: catalog, path: "/employee/", id: id) } label: { Label("Permission", systemImage: "lock.shield") } }
            if store.owner, login.uid.exists { NavigationLink { AccountDetail(account: login, catalog: catalog) } label: { Label("Sign-in records and support", systemImage: "person.badge.key") } }
            if !rules.assignable.list.isEmpty { Button { picking = true } label: { Label("Assign employee", systemImage: "person.fill.checkmark") } }
        }
    }

    @ViewBuilder private var notes: some View {
        if !problem.isEmpty { Notice(text: problem, error: true) }
        if needsPasskey { Button("Verify with Face ID again") { Task { await perform { try await session.confirmPasskey(); needsPasskey = false } } } }
        if !message.isEmpty { Label(message, systemImage: "checkmark.circle.fill").foregroundColor(.good) }
    }

    // MARK: Profile and reporting

    @ViewBuilder private var profile: some View {
        let editable = rules.profile.bool
        Section {
            entry("Name", "name", editable)
            entry("Nickname", "nickname", editable)
            entry("Email", "email", editable, email: true)
            entry("HAS email", "companyEmail", editable, email: true)
            if store.access.isServerOwner.bool { entry("Login email", "username", !person.isAdministrator.bool && !person.isServerOwner.bool, email: true) }
            if editable {
                Picker("Title", selection: Binding(get: { title }, set: { title = $0; retitle() })) { ForEach(rules.titles.list.map(\.text), id: \.self) { Text($0).tag($0) } }.pickerStyle(.navigationLink)
            } else { LabeledContent("Title", value: title) }
        } header: { Text("Profile") } footer: { if store.access.isServerOwner.bool { Text("Changing the login email also changes the email used to sign in.") } }
        reporting
        if title != "Safety Advocate" { accountSlots }
        if rules.admin.bool, editable { stationList }
        if editable || rules.reporting.bool { Section { Button("Save changes") { Task { await save() } }.disabled(!edited) } }
        reports
        maintenance
    }

    private var reporting: some View {
        let places = rules.memberships.list.map { Workspace(station: $0.station.text, account: $0.account.text) }
        return Section("Reporting line") {
            if places.count > 1 {
                Picker("Reporting account", selection: Binding(get: { scope ?? places[0] }, set: { scope = $0 == places[0] ? nil : $0; show(keepFields: true) })) {
                    ForEach(places, id: \.self) { Text(label($0)).tag($0) }
                }
            }
            if rules.reporting.bool {
                Picker("Reports to", selection: $manager) {
                    Text("Not assigned").tag("")
                    ForEach(rules.managers.list) { row in Text(managerLabel(row)).tag(row.id) }
                }
                .pickerStyle(.navigationLink)
            } else { LabeledContent("Reports to", value: rules.managers.list.first { $0.id == manager }.map(managerLabel) ?? "Not assigned") }
            if !rules.level.titles.list.isEmpty, !edited { Button { message = ""; inserting = true } label: { Label("Insert a level above", systemImage: "arrow.up.and.line.horizontal.and.arrow.down") } }
            if rules.removable.bool {
                Button("Remove this level", role: .destructive) { removingLevel = true }
                    .confirmationDialog("Remove this level?", isPresented: $removingLevel, titleVisibility: .visible) {
                        Button("Remove this level", role: .destructive) { Task { await removeLevel() } }
                    } message: { Text("Direct reports will reconnect to \(managerName)." + (rules.placeholder.bool ? " This added placeholder will be removed." : " The employee’s real profile will remain without a manager.")) }
            }
        }
    }

    private var accountSlots: some View {
        let editable = rules.admin.bool && rules.profile.bool
        return Section("Accounts") {
            ForEach(0..<3, id: \.self) { slot in
                let name = ["Main account", "2nd account", "3rd account"][slot]
                if editable {
                    Picker(name, selection: $slots[slot]) {
                        if slot > 0 { Text("None").tag(Workspace?.none) }
                        ForEach(options(slot), id: \.self) { Text(label($0)).tag(Workspace?.some($0)) }
                    }
                    .pickerStyle(.navigationLink)
                } else { LabeledContent(name, value: slots[slot].map(label) ?? "None") }
            }
        }
    }

    private func options(_ slot: Int) -> [Workspace] {
        var list = Set(store.accounts.filter { slot == 0 || $0.station != "HQ" })
        // Station managers can have a station without a Main account.
        if slot == 0, rules.stationTitle.bool { for name in stations { list.insert(Workspace(station: name, account: "")) } }
        if let current = slots[slot] { list.insert(current) }
        return list.sorted { $0.label < $1.label }
    }

    private var stationList: some View {
        let all = Array(Set(store.accounts.map(\.station)).union(stations)).sorted()
        return Section {
            NavigationLink {
                List(all, id: \.self) { name in
                    Toggle(name, isOn: Binding(get: { stations.contains(name) }, set: { if $0 { stations.insert(name) } else { stations.remove(name) } }))
                }
                .wavePage().navigationTitle("Assigned stations").navigationBarTitleDisplayMode(.inline)
            } label: { LabeledContent("Assigned stations", value: stations.sorted().joined(separator: ", ")) }
        } footer: { Text("The stations of the accounts above are added when you save.") }
    }

    @ViewBuilder private var reports: some View {
        let list = rules.reports.list
        if !list.isEmpty {
            Section("Direct reports · \(list.count)") {
                ForEach(list) { row in
                    NavigationLink { PersonView(store: store, id: row.id, login: store.rows?.first { $0.employeeId.text == row.id } ?? JSON(), catalog: catalog) } label: {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(row.name.text).foregroundColor(.navy)
                            Text(row.position.text).font(.footnote).foregroundColor(.muted)
                        }
                    }
                }
            }
        }
    }

    @ViewBuilder private var maintenance: some View {
        if security.resetPassword.bool || security.resetPasskey.bool || rules.mayMerge.bool || rules.canDelete.bool {
            Section("Account actions") {
                if security.resetPassword.bool {
                    Button("Reset password") { askReset = true }
                        .confirmationDialog("Send a password reset email to \(person.name.text)?", isPresented: $askReset, titleVisibility: .visible) {
                            Button("Send email") { Task { await perform { let reply = try await API.shared.load("/employee-security-api/password-reset/" + id, body: [:]); message = "Password reset email sent to \(reply.email.text)." } } }
                        }
                }
                if security.resetPasskey.bool { Button("Reset passkey") { Task { await perform { authorization = try await API.shared.load("/employee-admin-api/organization/passkey-authorization/" + id) } } } }
                if rules.mayMerge.bool { Button("Merge into another profile") { picking = true } }
                if rules.canDelete.bool {
                    Button("Delete employee", role: .destructive) { deleting = true }
                        .confirmationDialog("Delete \(person.name.text)?", isPresented: $deleting, titleVisibility: .visible) {
                            Button("Delete employee", role: .destructive) { Task { await remove() } }
                        } message: { Text("This deletes the employee profile, permissions, linked login accounts and sign-in credentials. Business history will remain. This cannot be undone.") }
                }
            }
        }
    }

    private var picker: some View {
        let assigning = rules.vacant.bool
        let allowed = Set((assigning ? rules.assignable : rules.mergeable).list.map(\.text))
        return PersonPicker(title: assigning ? "Assign employee" : "Merge into", people: store.data.employees.list.filter { allowed.contains($0.id) }) { choice in
            picking = false
            if assigning { Task { await assign(choice) } } else {
                // The question can only appear once this list has closed.
                Task { try? await Task.sleep(nanoseconds: 600_000_000); target = choice }
            }
        }
    }

    // MARK: PBB settings

    @ViewBuilder private var certificates: some View {
        let editable = rules.pbb.bool
        let training = ["IAH", "ATL", "DFW", "AUS"].contains(person.station.text.uppercased())
        let msc = person.station.text.uppercased() == "LAX" && (!store.access.canViewMsc.exists || store.access.canViewMsc.bool)
        Section {
            if training {
                Toggle("Training completion confirmed", isOn: Binding(
                    get: { fields["pbbId"] == Self.trainingID && fields["pbbExpiry"] == Self.trainingExpiry },
                    set: { fields["pbbId"] = $0 ? Self.trainingID : ""; fields["pbbExpiry"] = $0 ? Self.trainingExpiry : "" }))
                    .disabled(!editable)
            } else {
                entry("PBB ID", "pbbId", editable)
                ExpiryRow(title: "Valid through", value: binding("pbbExpiry"), editable: editable)
                if msc {
                    entry("MSC PBB ID", "pbbMscId", editable)
                    ExpiryRow(title: "MSC valid through", value: binding("pbbMscExpiry"), editable: editable)
                }
            }
            if editable { Button("Save PBB settings") { Task { await savePBB(msc: msc) } }.disabled(Self.certificates.allSatisfy { fields[$0] == person[$0].text }) }
        } header: { Text("PBB settings") } footer: { if editable, !training { Text("Enter each PBB ID together with its valid-through date.") } }
    }

    // MARK: Editing

    private func label(_ place: Workspace) -> String { place.account.isEmpty ? place.station + " · Station only" : place.label }
    private func managerLabel(_ row: JSON) -> String { JSON.joined(JSON(JSON.joined(row.station, row.account)), row.position, row.name, by: " · ") }
    private func binding(_ key: String) -> Binding<String> { Binding(get: { fields[key] ?? "" }, set: { fields[key] = $0; message = "" }) }

    @ViewBuilder private func entry(_ name: String, _ key: String, _ editable: Bool, email: Bool = false) -> some View {
        if editable {
            LabeledContent(name) {
                TextField(name, text: binding(key)).multilineTextAlignment(.trailing)
                    .keyboardType(email ? .emailAddress : .default).textInputAutocapitalization(email ? .never : .words).autocorrectionDisabled()
            }
        } else {
            LabeledContent(name) { Text(person[key].text.isEmpty ? "—" : person[key].text).lineLimit(1).minimumScaleFactor(0.6) }
        }
    }

    private func start() async {
        guard fields.isEmpty else { return }
        show()
        guard !pbbOnly else { return }
        async let picture = try? API.shared.load("/employee-api/people/" + id)
        async let allowed = try? API.shared.load("/employee-security-api/capabilities/" + id)
        let (first, second) = await (picture, allowed)
        avatar = first?.employee.avatar.text ?? ""
        security = second ?? JSON()
    }

    /// Shows what is saved. Another reporting account changes only the reporting line.
    private func show(keepFields: Bool = false) {
        if !keepFields {
            fields = Dictionary(uniqueKeysWithValues: (Self.texts + Self.certificates).map { ($0, person[$0].text) })
            slots = savedSlots
            stations = savedStations
        }
        rules = PeopleRules.form(id, scope: scope, title: "")
        title = rules.titles.list.first?.text ?? person.position.text
        manager = rules.reportsTo.text
    }

    /// A new title offers the managers above it.
    private func retitle() {
        message = ""
        rules = PeopleRules.form(id, scope: scope, title: title)
        if !rules.managers.list.contains(where: { $0.id == manager }) { manager = "" }
    }

    private var savedTitle: String { rules.titles.list.first?.text ?? "" }
    private var edited: Bool {
        if manager != rules.reportsTo.text { return true }
        guard rules.profile.bool else { return false }
        return title != savedTitle || slots != savedSlots || stations != savedStations || Self.texts.contains { fields[$0] != person[$0].text }
    }

    private func save() async {
        if rules.secondary.bool, let scope {
            let chosen = manager
            await perform {
                try await store.save(PeopleStore.root + "/membership-reporting", ["id": id, "scope": ["station": scope.station, "account": scope.account], "reportsTo": chosen])
                show(keepFields: true)
                message = "Reporting line saved for \(scope.label)."
            }
            return
        }
        var changes: [String: Any] = [:]
        if rules.profile.bool {
            for key in Self.texts where fields[key] != person[key].text { changes[key] = (fields[key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
            if title != savedTitle { changes["position"] = title }
        }
        if manager != rules.reportsTo.text { changes["reportsTo"] = manager }
        let safety = title == "Safety Advocate"
        if rules.admin.bool, rules.profile.bool, slots != savedSlots || stations != savedStations || safety && title != savedTitle {
            guard let main = slots[0] else { problem = "Choose a Main account."; return }
            let stationOnly = safety || main.account.isEmpty
            if stationOnly, !rules.stationTitle.bool { problem = "Station only is available for station management titles."; return }
            let others = stationOnly ? [] : slots.dropFirst().compactMap { $0 }
            if stationOnly, !safety, slots[1] != nil || slots[2] != nil { problem = "Choose a Main account to use the 2nd and 3rd account."; return }
            if Set([main] + others).count != others.count + 1 { problem = "Choose distinct Main, 2nd and 3rd accounts."; return }
            let places = safety ? [main.station] : stations.union(([main] + others).map(\.station)).sorted()
            changes["station"] = main.station
            changes["account"] = stationOnly ? "" : main.account
            changes["stationOnly"] = stationOnly
            changes["workspaceStations"] = places
            changes["additionalAccounts"] = others.map { ["station": $0.station, "account": $0.account] }
        }
        guard !changes.isEmpty else { return }
        if let name = changes["name"] as? String, name.isEmpty { problem = "Enter the employee name."; return }
        let reason = PeopleRules.check(id, changes)
        if !reason.isEmpty { problem = reason; return }
        let typed = fields.filter { Self.certificates.contains($0.key) }
        await perform {
            try await store.save(PeopleStore.root, ["id": id, "changes": changes])
            scope = nil
            show()
            // Keep what was typed in the PBB section.
            fields.merge(typed) { $1 }
            message = "Employee profile updated."
        }
    }

    private func savePBB(msc: Bool) async {
        let value = { (key: String) in (fields[key] ?? "").trimmingCharacters(in: .whitespacesAndNewlines) }
        for (number, expiry) in [("pbbId", "pbbExpiry"), ("pbbMscId", "pbbMscExpiry")] where value(number).isEmpty != value(expiry).isEmpty {
            problem = "Enter each PBB ID together with its valid-through date."
            return
        }
        var body: [String: Any] = ["id": id, "pbbId": value("pbbId"), "pbbExpiry": value("pbbExpiry")]
        if msc { body["pbbMscId"] = value("pbbMscId"); body["pbbMscExpiry"] = value("pbbMscExpiry") }
        await perform {
            try await store.save("/employee-admin-api/pbb", body)
            for key in Self.certificates { fields[key] = person[key].text }
            message = "PBB settings saved."
        }
    }

    private var managerName: String { rules.managers.list.first { $0.id == rules.reportsTo.text }?.name.text ?? "the manager above" }

    private func removeLevel() async {
        await perform {
            try await store.save(PeopleStore.root + "/remove", ["id": id])
            await store.load()
            dismiss()
        }
    }

    private func assign(_ choice: JSON) async {
        await perform {
            try await store.save(PeopleStore.root + "/assign", ["id": id, "employeeId": choice.id])
            await store.load()
            dismiss()
        }
    }

    private func merge(_ choice: JSON) async {
        await perform {
            try await store.save(PeopleStore.root + "/merge", ["id": id, "employeeId": choice.id])
            await store.load()
            dismiss()
        }
    }

    private func remove() async {
        await perform {
            try await store.save(PeopleStore.root + "/delete-employee", ["id": id, "confirmation": person.name.text])
            await store.load()
            dismiss()
        }
    }

    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        message = ""
        do { try await work() }
        catch let error as APIError {
            needsPasskey = ["PASSKEY_REAUTH_REQUIRED", "REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(error.code)
            problem = error.message
        } catch { problem = error.localizedDescription }
    }
}

/// A new person between an employee, or a whole team, and their manager.
struct InsertLevelForm: View {
    @Environment(\.dismiss) private var dismiss
    var store: PeopleStore
    var level: JSON
    var below: String
    var manager: String
    var added: (String) -> Void
    @State private var name = ""
    @State private var title = ""
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        Form {
            Section {
                Picker("Title", selection: $title) { ForEach(level.titles.list.map(\.text), id: \.self) { Text($0).tag($0) } }.pickerStyle(.navigationLink)
                TextField("Employee name", text: $name).textContentType(.name).autocorrectionDisabled()
            } footer: { Text("\(manager) → new level → \(below)") }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Insert a level").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Insert") { Task { await save() } }.disabled(busy || title.isEmpty || clean.isEmpty) }
        }
        .onAppear { if title.isEmpty { title = level.titles.list.first?.text ?? "" } }
    }

    private var clean: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func save() async {
        busy = true
        defer { busy = false }
        do {
            try await store.save(PeopleStore.root + "/insert", ["targetId": level.target.text, "position": title, "name": clean])
            await store.load()
            added(clean)
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

/// The Jet Bridge checklists someone signed, newest first.
private struct PBBHistorySection: View {
    var employee: String
    @State private var role = "driver"
    @State private var entries: [JSON] = []
    @State private var next = ""
    @State private var loading = true
    @State private var problem = ""

    var body: some View {
        Section {
            Picker("Role", selection: $role) { Text("Driver").tag("driver"); Text("Spotter").tag("spotter") }.pickerStyle(.segmented)
            ForEach(Array(entries.enumerated()), id: \.offset) { _, row in
                VStack(alignment: .leading, spacing: 3) {
                    Text(JSON.joined(row.account, row.flight, row.bridge, by: " · ")).font(.headline).foregroundColor(.navy)
                    Text([row.operation.text == "departure" ? "Departure" : "Arrival", row.gate.text.isEmpty ? "" : "Gate " + row.gate.text, row.at.pacificTime].filter { !$0.isEmpty }.joined(separator: " · ")).font(.footnote).foregroundColor(.muted)
                }
            }
            if loading { ProgressView() }
            else if !problem.isEmpty { Notice(text: problem, error: true) }
            else if entries.isEmpty { Text("No PBB history for this role.").foregroundColor(.muted) }
            else if !next.isEmpty { Button("Load more") { Task { await load(more: true) } } }
        } header: { Text("PBB history") }
        .task(id: role) { await load(more: false) }
    }

    private func load(more: Bool) async {
        loading = true
        if !more { entries = []; next = "" }
        var search = URLComponents()
        search.queryItems = [URLQueryItem(name: "employeeId", value: employee), URLQueryItem(name: "role", value: role)] + (more ? [URLQueryItem(name: "cursor", value: next)] : [])
        do {
            let reply = try await API.shared.load("/pbb-history-api?" + (search.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B"))
            guard !Task.isCancelled else { return }
            entries += reply.entries.list
            next = reply.nextCursor.text
            problem = ""
        } catch { if Task.isCancelled { return }; problem = error.localizedDescription }
        loading = false
    }
}
