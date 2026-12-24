import SwiftUI
import QuickLook

/// People & Access: login accounts, their sign-in problems, new accounts and scheduled reminders.
/// The server decides who may open each part; a page the server refuses says so.
struct AdminView: View {
    @State private var reply: JSON?
    @State private var catalog: JSON?
    @State private var problem = ""
    @State private var query = ""
    @State private var station = ""
    @State private var state = AccountState.all
    @State private var order = AccountOrder.name
    @State private var document: URL?
    @State private var exporting = false

    private enum AccountState: String, CaseIterable { case all = "Any status", neverSignedIn = "No recorded login", unverified = "Email unverified", noPasskey = "No passkey", disabled = "Disabled", noAccount = "No login account" }
    private enum AccountOrder: String, CaseIterable { case name = "Name", lastSignIn = "Last sign-in", created = "Created", requested = "Requested by" }
    private var owner: Bool { reply?.showAudit.bool == true }
    /// Everyone, also people without a login account, as managers see them.
    private var everyone: [JSON] { (reply?.accounts.list ?? []) + (reply?.withoutLogin.list ?? []) }

    private var shown: [JSON] {
        let words = query.lowercased().split(separator: " ")
        let rows = everyone.filter { row in
            let text = JSON.joined(row.name, row.email, row.position, row.station, row.account, row.requestedBy, by: " ").lowercased()
            return (station.isEmpty || AccountStatistics.stations(row).contains(station)) && matches(row) && words.allSatisfy { text.contains($0) }
        }
        switch order {
        case .name: return rows.sorted { $0.name.text.localizedCaseInsensitiveCompare($1.name.text) == .orderedAscending }
        case .lastSignIn: return rows.sorted { $0.lastHasLogin.text > $1.lastHasLogin.text }
        case .created: return rows.sorted { $0.createdAt.text > $1.createdAt.text }
        case .requested: return rows.sorted { $0.requestedBy.text < $1.requestedBy.text }
        }
    }

    private func matches(_ row: JSON) -> Bool {
        if row.noLoginAccount.bool { return state == .all || state == .noAccount }
        switch state {
        case .all: return true
        case .noAccount: return false
        case .neverSignedIn: return !row.lastHasLogin.exists
        case .unverified: return !row.emailVerified.bool
        case .noPasskey: return row.passkeyCount.int == 0
        case .disabled: return row.disabled.bool || row.missingAccount.bool
        }
    }

    var body: some View {
        let accounts = shown
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            if owner || catalog != nil {
                Section {
                    if let catalog { NavigationLink { PermissionsView(catalog: catalog) } label: { Label("Permissions", systemImage: "lock.shield") } }
                    if owner {
                        NavigationLink { PendingView() } label: { Label("Create account & pending accounts", systemImage: "person.badge.plus") }
                        NavigationLink { StatisticsView(rows: reply?.accounts.list ?? []) } label: { Label("Statistics", systemImage: "chart.bar.fill") }
                    }
                }
            }
            NotificationLinks()
            if reply != nil {
                Section {
                    if owner {
                        Picker("Status", selection: $state) { ForEach(AccountState.allCases, id: \.self) { Text($0.rawValue).tag($0) } }
                        Picker("Sort by", selection: $order) { ForEach(AccountOrder.allCases, id: \.self) { Text($0.rawValue).tag($0) } }
                        Button { Task { await export(accounts) } } label: { HStack { Label("Download Excel", systemImage: "arrow.down.doc"); if exporting { Spacer(); ProgressView() } } }.disabled(exporting || !accounts.contains { !$0.noLoginAccount.bool })
                    }
                    ForEach(Array(accounts.enumerated()), id: \.offset) { _, row in
                        NavigationLink { AccountDetail(account: row, catalog: catalog) } label: { line(row) }
                    }
                } header: { Text("\(accounts.count) account\(accounts.count == 1 ? "" : "s")") }
            }
        }
        .wavePage()
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .searchable(text: $query, prompt: "Name, email, title or account")
        .navigationTitle("Admin")
        .toolbar {
            Menu(station.isEmpty ? "All stations" : station) {
                Button("All stations") { station = "" }
                ForEach(Array(Set(everyone.flatMap(AccountStatistics.stations))).sorted(), id: \.self) { name in Button(name) { station = name } }
            }
        }
        .quickLookPreview($document)
        .refreshable { await load(refresh: true) }
        .task { if reply == nil { await load() } }
        .task { if catalog == nil { catalog = try? await API.shared.load("/personal-access-api") } }
    }

    private func line(_ row: JSON) -> some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(row.name.text).font(.headline).foregroundColor(.navy)
                Spacer()
                if row.noLoginAccount.bool { StateBadge(text: "No login account") } else if row.missingAccount.bool { StateBadge(text: "Removed") } else if row.disabled.bool { StateBadge(text: "Disabled") }
            }
            Text(JSON.joined(row.position, row.station, row.account, by: " · ")).font(.subheadline).foregroundColor(.muted)
            if !row.email.text.isEmpty { Text(row.email.text).font(.footnote).foregroundColor(.muted) }
        }
    }

    private func load(refresh: Bool = false) async {
        do { reply = try await API.shared.load("/admin-accounts-api?summary=1" + (refresh ? "&refresh=1" : "")); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    /// The same workbook as the website, with the accounts listed now.
    private func export(_ rows: [JSON]) async {
        exporting = true
        defer { exporting = false }
        problem = ""
        do {
            let day = ISO8601DateFormatter().string(from: Date()).prefix(10)
            document = try await API.shared.file("/admin-accounts-api/export", body: ["uids": rows.filter { !$0.noLoginAccount.bool }.map(\.uid.text), "station": station, "account": ""], name: "HAS-Admin-\(day).xlsx")
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - One account

struct AccountDetail: View {
    @EnvironmentObject private var session: Session
    var account: JSON
    var catalog: JSON?
    @State private var records: [JSON] = []
    @State private var recreating = false
    @State private var support = JSON()
    @State private var problem = ""
    @State private var message = ""
    @State private var busy = false
    @State private var needsPasskey = false
    @State private var askReset = false
    @State private var authorization: JSON?

    private var id: String { account.employeeId.text }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                VStack(alignment: .leading, spacing: 14) {
                    Text(account.name.text).font(.title3.bold()).foregroundColor(.navy)
                    Facts(rows: facts)
                }
                .card()
                if let catalog, !id.isEmpty { NavigationLink { PermissionEditor(catalog: catalog, path: "/employee/", id: id) } label: { Text("Permissions").frame(maxWidth: .infinity) }.buttonStyle(OutlineButton()) }
                if support.exists { supportCard }
                if account.showAudit.bool, !id.isEmpty { SingleLoginCard(employee: id, name: account.name.text) }
                if !problem.isEmpty { Notice(text: problem, error: true) }
                if needsPasskey { Button("Verify with Face ID again") { Task { await perform { try await session.confirmPasskey(); needsPasskey = false } } }.buttonStyle(FilledButton()) }
                if !message.isEmpty { Notice(text: message) }
                if !records.isEmpty { creation }
                if !support.history.list.isEmpty { history }
            }
            .disabled(busy)
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle("Account").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task { await load() }
        .confirmationDialog("Send a password reset email to \(support.email.text)?", isPresented: $askReset, titleVisibility: .visible) {
            Button("Send email") { Task { await perform { let reply = try await API.shared.load("/employee-security-api/password-reset/" + id, body: [:]); message = "Password reset email sent to \(reply.email.text)." } } }
        }
        .confirmationDialog("Delete and re-create the login for \(support.email.text)? Old passkeys and sessions will be removed. The employee profile will be retained and a new Welcome Email will be sent.", isPresented: $recreating, titleVisibility: .visible) {
            Button("Re-Create", role: .destructive) { Task { await perform { try await recreate() } } }
        }
        .sheet(isPresented: Binding(get: { authorization != nil }, set: { if !$0 { authorization = nil } })) {
            NavigationStack { PasskeyResetForm(employee: id, state: authorization ?? JSON()) { message = "Passkey setup authorized. Ask the employee to sign in with email and password and create a new passkey."; await load() } }
        }
    }

    private var facts: [(String, String)] {
        var rows = [("Title", account.position.text), ("Main account", JSON.joined(account.station, account.account)), ("Other accounts", account.additionalAccounts.list.map { JSON.joined($0.station, $0.account) }.joined(separator: ", ")), ("Login email", account.email.text)]
        if account.showAudit.bool {
            rows += [("Status", account.disabled.bool ? "Disabled" : "Enabled"), ("Password set", account.passwordSet.bool ? "Yes" : "No"), ("Email", account.emailVerified.bool ? "Verified" : "Unverified"), ("Passkeys", "\(account.passkeyCount.int)"),
                     ("Last sign-in", account.lastHasLogin.pacificTime), ("Created", account.createdAt.pacificTime), ("Requested by", account.requestedBy.text), ("PBB checklists", "\(account.pbbChecklistCount.int)")]
        }
        return rows
    }

    private var supportCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Login support").font(.headline).foregroundColor(.navy)
            if support.issues.list.isEmpty { Text("No account block was found in the available records.").font(.subheadline).foregroundColor(.muted) }
            ForEach(Array(support.issues.list.enumerated()), id: \.offset) { _, issue in
                VStack(alignment: .leading, spacing: 3) {
                    Text(issue.problem.text).font(.subheadline.bold()).foregroundColor(.navy)
                    Text(issue.solution.text).font(.footnote).foregroundColor(.muted)
                }
            }
            if support.canResendWelcome.bool, support.emailVerified.exists, !support.emailVerified.bool {
                action("Resend welcome email") { await perform { let reply = try await API.shared.load("/employee-security-api/welcome-resend/" + id, body: [:]); message = "Welcome email sent to \(reply.email.text)." } }
            }
            if support.canResetPassword.bool { action("Send password reset email") { askReset = true } }
            if support.canResetPasskey.bool {
                action(support.credentialCount.int > 0 ? "Reset passkey / authorize setup" : "Authorize passkey setup") { await perform { authorization = try await API.shared.load("/employee-admin-api/organization/passkey-authorization/" + id) } }
            }
            if support.canReCreate.bool || support.recreation.exists {
                let state = support.recreation.state.text
                action(state == "failed" ? "Retry Re-Create" : state == "queued" ? "Check Re-Create status" : "Re-Create login") {
                    if ["failed", "queued"].contains(state) { await perform { try await recreate() } } else { recreating = true }
                }
            }
        }
        .card()
    }

    /// Deletes the login and makes a new one. An unfinished operation is resumed instead of starting a second one.
    private func recreate() async throws {
        let path = "/employee-security-api/recreate/" + id
        let selected = try await API.shared.load(path)
        let unfinished = selected.operation.exists && selected.operation.state.text != "completed"
        message = "Re-creating login and sending Welcome Email…"
        var result = try await API.shared.load(path, body: ["requestId": unfinished ? selected.operation.requestId.text : UUID().uuidString.lowercased(), "version": selected.version.text, "confirmation": selected.email.text])
        for _ in 0..<40 where result.state.text == "queued" {
            try await Task.sleep(nanoseconds: 1_500_000_000)
            result = try await API.shared.load(path).operation
        }
        await load()
        message = ""
        switch result.state.text {
        case "completed": message = "Login re-created. Welcome Email sent to \(result.email.text)."
        case "failed": throw APIError(message: result.error.text.isEmpty ? "Re-creation needs attention. Retry to resume the same operation." : result.error.text)
        default: message = "Re-creation is still running. Pull down to check again."
        }
    }

    private var creation: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Request and creation history").font(.headline).foregroundColor(.navy)
            ForEach(Array(records.reversed().enumerated()), id: \.offset) { _, record in
                VStack(alignment: .leading, spacing: 8) {
                    Text(record.status.text == "complete" ? "Account created" : record.status.text.replacingOccurrences(of: "_", with: " ").capitalized).font(.subheadline.bold()).foregroundColor(.navy)
                    Text(record.actor.text == "system:new-access" ? "Automatic creation" : "Created by " + (record.actor.text.isEmpty ? "Not recorded" : record.actor.text)).font(.footnote).foregroundColor(.muted)
                    Facts(rows: [("Requested by", record.requestedBy.text), ("Requested", record.requestedAt.pacificTime), ("Creation started", record.createdAt.pacificTime), ("Welcome email", JSON.joined(record.welcomeStatus, JSON(record.welcomeSentAt.pacificTime), by: " · "))])
                }
            }
        }
        .card()
    }

    private func action(_ title: String, _ work: @escaping () async -> Void) -> some View {
        Button { Task { await work() } } label: { Text(title).frame(maxWidth: .infinity) }.buttonStyle(OutlineButton())
    }

    private var history: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Login and operation history").font(.headline).foregroundColor(.navy)
            ForEach(Array(support.history.list.prefix(40).enumerated()), id: \.offset) { _, event in
                VStack(alignment: .leading, spacing: 2) {
                    Text(event.action.text.replacingOccurrences(of: "_", with: " ").capitalized).font(.subheadline).foregroundColor(.navy)
                    Text([when(event.at), event.actor.text].filter { !$0.isEmpty }.joined(separator: " · ")).font(.footnote).foregroundColor(.muted)
                }
            }
        }
        .card()
    }

    private func when(_ value: JSON) -> String {
        value.raw is NSNumber ? JSON(ISO8601DateFormatter().string(from: Date(timeIntervalSince1970: Double(value.int) / 1000))).pacificTime : value.pacificTime
    }

    private func load() async {
        guard account.showAudit.bool else { return }
        if let uid = account.uid.text.addingPercentEncoding(withAllowedCharacters: .alphanumerics), !uid.isEmpty, let latest = try? await API.shared.load("/admin-accounts-api/" + uid) { records = latest.records.list }
        guard !id.isEmpty else { return }
        do { support = try await API.shared.load("/employee-security-api/login-support/" + id) }
        catch let error as APIError where error.status == 403 {}
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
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

private struct PasskeyResetForm: View {
    @Environment(\.dismiss) private var dismiss
    var employee: String
    var state: JSON
    var done: () async -> Void
    @State private var verified = false
    @State private var revoke = false
    @State private var email = ""
    @State private var reason = ""
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        let replacing = state.credentialCount.int > 0
        Form {
            Section {
                Toggle("I independently verified this employee’s identity", isOn: $verified)
                TextField("How was the identity verified?", text: $reason, axis: .vertical)
                if replacing { Toggle("Revoke existing passkeys and sessions", isOn: $revoke) }
            } footer: {
                Text(replacing ? "This revokes existing passkeys and sessions, and opens 7 days for replacement setup. The employee password stays the same." : "This opens 7 days for passkey setup. The employee must sign in with email and password.")
            }
            Section("Type the login email: \(state.email.text)") { TextField("Login email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled() }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Authorize passkey").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Authorize") { Task { await save() } }.disabled(busy || !verified || email.isEmpty || reason.count < 10 || replacing && !revoke) }
        }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        do {
            _ = try await API.shared.load("/employee-admin-api/organization/passkey-authorization/" + employee, body: ["version": state.version.text, "identityVerified": verified, "revokeExisting": revoke, "confirmation": email, "reason": reason.trimmingCharacters(in: .whitespacesAndNewlines)])
            await done()
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - New and pending accounts

struct PendingView: View {
    @State private var reply: JSON?
    @State private var problem = ""
    @State private var creating = false

    var body: some View {
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            if let reply {
                Button { creating = true } label: { Label("Create account", systemImage: "person.badge.plus") }
                Section("Waiting for assignment") {
                    if reply.pending.list.isEmpty { Text("No accounts are waiting for assignment.").foregroundColor(.muted) }
                    ForEach(Array(reply.pending.list.enumerated()), id: \.offset) { _, user in
                        NavigationLink { AccountForm(data: reply, user: user) { await load() } } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(user.email.text).foregroundColor(.navy)
                                Text(JSON.joined(user.displayName, JSON(user.createdAt.pacificTime), by: " · ")).font(.footnote).foregroundColor(.muted)
                            }
                        }
                    }
                }
            }
        }
        .wavePage()
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle("Accounts").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load(refresh: true) }
        .task { await load() }
        .sheet(isPresented: $creating) { NavigationStack { AccountForm(data: reply ?? JSON(), user: nil) { await load() }.toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { creating = false } } } } }
    }

    private func load(refresh: Bool = false) async {
        do { reply = try await API.shared.load("/employee-admin-api/pending" + (refresh ? "?refresh=1" : "")); problem = "" }
        catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

/// Creates a login (user is nil) or links a waiting login to an employee profile.
struct AccountForm: View {
    @Environment(\.dismiss) private var dismiss
    var data: JSON
    var user: JSON?
    /// The new access request this account is for. It fills the form and is recorded with the account.
    var request: JSON?
    var saved: () async -> Void
    /// Kept for the whole form, so trying again never creates a second account.
    @State private var operation = UUID().uuidString.lowercased()
    @State private var email = ""
    @State private var name = ""
    @State private var employee = ""
    @State private var position = "Agent"
    @State private var scope: Workspace?
    @State private var manager = ""
    @State private var managers: [JSON]?
    @State private var problem = ""
    @State private var busy = false
    @State private var ready = false

    var body: some View {
        let accounts = data.accounts.list.map { Workspace(station: $0.station.text, account: $0.account.text) }
        Form {
            Section {
                if let user { LabeledContent("Login", value: user.email.text) }
                else { TextField("Email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled() }
                NavigationLink {
                    PersonPicker(title: "Employee", people: data.employees.list) { choose($0) }
                } label: { LabeledContent("Employee profile", value: data.employees.list.first { $0.id == employee }?.name.text ?? "Create new") }
                if !employee.isEmpty { Button("Create a new profile instead") { employee = "" } }
                else if let twin { Text("\(twin.name.text) (\(JSON.joined(twin.position, twin.station, twin.account))) already has a profile. Choose it above if this is the same person.").font(.footnote).foregroundColor(.amber) }
            }
            Section {
                TextField("Full name", text: $name)
                Picker("Title", selection: $position) { ForEach(data.positions.list.map(\.text), id: \.self) { Text($0).tag($0) } }.pickerStyle(.navigationLink)
                Picker("Main account", selection: $scope) {
                    Text("Choose").tag(Workspace?.none)
                    ForEach(accounts, id: \.self) { Text($0.label).tag(Workspace?.some($0)) }
                }
                .pickerStyle(.navigationLink)
                if let managers {
                    Picker("Reports to", selection: $manager) {
                        Text("Not assigned").tag("")
                        ForEach(managers) { Text(JSON.joined($0.position, $0.name, by: " · ")).tag($0.id) }
                    }
                    .pickerStyle(.navigationLink)
                } else if scope != nil { ProgressView() }
            } footer: { if user == nil { Text("A welcome email is sent. The employee verifies the email and sets a password.") } }
            Button(user == nil ? "Create account & send welcome email" : "Assign account") { Task { await save() } }.disabled(busy || scope == nil || managers == nil)
            if busy { ProgressView() }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle(user == nil ? "Create account" : "Assign account").navigationBarTitleDisplayMode(.inline)
        .onAppear {
            guard !ready else { return }
            ready = true
            name = user?.displayName.text ?? ""
            if let request { fill(request.fields) }
            if let match = data.employees.list.first(where: { !$0.id.isEmpty && $0.id == user?.suggestedEmployeeId.text }) { choose(match) }
        }
        .task(id: "\(scope?.label ?? "")|\(position)|\(employee)") { await loadManagers() }
    }

    /// A profile with the same name, while a new one would be created.
    private var twin: JSON? {
        let wanted = name.lowercased().split(separator: " ").sorted()
        return wanted.isEmpty ? nil : data.employees.list.first { $0.name.text.lowercased().split(separator: " ").sorted() == wanted }
    }

    private func fill(_ fields: JSON) {
        email = fields.email.text
        name = fields.name.text
        if data.positions.list.contains(where: { $0.text == fields.position.text }) { position = fields.position.text }
        if data.accounts.list.contains(where: { $0.station.text == fields.station.text && $0.account.text == fields.account.text }) {
            scope = Workspace(station: fields.station.text, account: fields.account.text)
        }
        let wanted = email.lowercased()
        let matches = data.employees.list.filter { person in [person.loginId.text, person.username.text, person.email.text].contains { $0.lowercased() == wanted } }
        if !wanted.isEmpty, matches.count == 1 { choose(matches[0]) }
    }

    private func choose(_ person: JSON) {
        employee = person.id
        name = person.name.text
        position = person.position.text
        let own = Workspace(station: person.station.text, account: person.account.text)
        scope = data.accounts.list.contains { $0.station.text == own.station && $0.account.text == own.account } ? own : nil
    }

    private func loadManagers() async {
        managers = nil
        guard let scope else { return }
        var query = URLComponents()
        query.queryItems = ["station": scope.station, "account": scope.account, "employeeId": employee, "position": position].map { URLQueryItem(name: $0.key, value: $0.value) }
        do {
            let reply = try await API.shared.load("/employee-admin-api/pending/managers?" + (query.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B"))
            guard !Task.isCancelled else { return }
            manager = reply.managers.list.contains { $0.id == reply.defaultReportsTo.text } ? reply.defaultReportsTo.text : ""
            managers = reply.managers.list
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save() async {
        guard let scope else { return }
        busy = true
        defer { busy = false }
        problem = ""
        var body: [String: Any] = ["revision": data.revision.int, "name": name.trimmingCharacters(in: .whitespaces), "position": position, "station": scope.station, "account": scope.account, "reportsTo": manager]
        if !employee.isEmpty { body["employeeId"] = employee }
        if let user { body["uid"] = user.uid.text } else { body["operationId"] = operation; body["email"] = email.trimmingCharacters(in: .whitespaces) }
        if user == nil, let request { body["requestId"] = request.id }
        do {
            _ = try await API.shared.load("/employee-admin-api/pending/" + (user == nil ? "create" : "assign"), body: body)
            await saved()
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - Notifications and reminders

struct NotificationScope: Hashable {
    var type: String
    var station = ""
    var account = ""

    var label: String { type == "company" ? "Company wide" : type == "station" ? station + " · All accounts" : station + " / " + account }
    var fields: [String: Any] { ["type": type, "station": station, "account": account].filter { !$0.value.isEmpty } }
    var query: String {
        var parts = URLComponents()
        parts.queryItems = fields.map { URLQueryItem(name: $0.key, value: $0.value as? String) }
        return parts.percentEncodedQuery ?? ""
    }

    init(type: String, station: String = "", account: String = "") {
        self.type = type
        self.station = station
        self.account = account
    }
    init(_ row: JSON) { self.init(type: row.type.text, station: row.station.text, account: row.account.text) }

    /// Everything this person may manage, widest first.
    static func options(_ context: JSON) -> [NotificationScope] {
        let accounts = PermissionDraft.scopes(context.accounts), level = context.access.level.text
        let stations = accounts.reduce(into: [String]()) { if !$0.contains($1.station) { $0.append($1.station) } }
        return (level == "company" ? [NotificationScope(type: "company")] : []) + (level == "account" ? [] : stations.map { NotificationScope(type: "station", station: $0) })
            + accounts.map { NotificationScope(type: "account", station: $0.station, account: $0.account) }
    }
    static func preferred(_ context: JSON) -> NotificationScope? {
        let all = options(context)
        return all.first { $0.type == "account" && $0.station == context.access.station.text && $0.account == context.access.account.text } ?? all.first
    }
}

/// Reminders and rules, for whoever the server lets manage them.
private struct NotificationLinks: View {
    @State private var context: JSON?
    var body: some View {
        Section {
            if let context {
                NavigationLink { RemindersView(context: context) } label: { Label("Scheduled reminders", systemImage: "bell.badge") }
                NavigationLink { NotificationRulesView(context: context) } label: { Label("Notification rules", systemImage: "bell.slash") }
            }
        }
        .task { if context == nil { context = try? await API.shared.load("/notification-admin-api/context") } }
    }
}

/// Which notifications go out in a company, station or account, and to which positions.
struct NotificationRulesView: View {
    var context: JSON
    @State private var scope: NotificationScope?
    @State private var reply: JSON?
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        List {
            Picker("For", selection: $scope) { ForEach(NotificationScope.options(context), id: \.self) { Text($0.label).tag(NotificationScope?.some($0)) } }.pickerStyle(.navigationLink)
            if !problem.isEmpty { Notice(text: problem, error: true) }
            if let reply {
                ForEach(Array(context.catalog.list.enumerated()), id: \.offset) { _, item in rule(item, reply) }
            } else if problem.isEmpty { ProgressView() }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle("Notification rules").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: scope) { if scope == nil { scope = NotificationScope.preferred(context) } else { await load() } }
    }

    private func rule(_ item: JSON, _ reply: JSON) -> some View {
        let key = item.key.text, setting = reply.settings[key]
        let on = setting.enabled.exists ? setting.enabled.bool : true
        let positions = setting.positions.list.map(\.text)
        let blocker = reply.inherited.list.first { $0.settings[key].enabled.exists && !$0.settings[key].enabled.bool }
        return Section {
            Toggle(item.label.text, isOn: Binding(get: { on && blocker == nil }, set: { value in Task { await save(key, enabled: value, positions: positions) } })).disabled(blocker != nil)
            if let blocker { Text("Off by " + NotificationScope(blocker.scope).label).font(.footnote).foregroundColor(.muted) }
            else {
                NavigationLink { PositionPicker(options: context.positions.list.map(\.text), chosen: Set(positions)) { chosen in await save(key, enabled: on, positions: chosen) } } label: {
                    LabeledContent("Positions", value: positions.isEmpty ? "All eligible" : positions.joined(separator: ", "))
                }
            }
        } footer: { Text(item.description.text) }
    }

    private func load() async {
        guard let scope else { return }
        do {
            let latest = try await API.shared.load("/notification-admin-api?" + scope.query)
            guard !Task.isCancelled else { return }
            reply = latest
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save(_ key: String, enabled: Bool, positions: [String]) async {
        guard let scope, let reply, !busy else { return }
        busy = true
        defer { busy = false }
        problem = ""
        var settings = reply.settings.raw as? [String: Any] ?? [:]
        settings[key] = ["enabled": enabled, "positions": positions] as [String: Any]
        do { self.reply = try await API.shared.load("/notification-admin-api/policy", body: ["scope": scope.fields, "revision": reply.revision.int, "settings": settings]) }
        catch { problem = error.localizedDescription }
    }
}

/// No choice means every eligible position.
private struct PositionPicker: View {
    @Environment(\.dismiss) private var dismiss
    var options: [String]
    @State var chosen: Set<String>
    var save: ([String]) async -> Void

    var body: some View {
        List {
            Section {
                ForEach(options, id: \.self) { name in Toggle(name, isOn: Binding(get: { chosen.contains(name) }, set: { if $0 { chosen.insert(name) } else { chosen.remove(name) } })) }
            } footer: { Text("Choose none to include all eligible positions.") }
        }
        .wavePage()
        .navigationTitle("Positions").navigationBarTitleDisplayMode(.inline)
        .toolbar { Button("Done") { dismiss(); Task { await save(options.filter { chosen.contains($0) }) } } }
    }
}

struct RemindersView: View {
    var context: JSON
    @State private var reply: JSON?
    @State private var scope: NotificationScope?
    @State private var problem = ""
    @State private var editing: JSON?

    var body: some View {
        List {
            if !problem.isEmpty { LoadProblem(text: problem) { Task { await load() } } }
            Picker("For", selection: $scope) { ForEach(NotificationScope.options(context), id: \.self) { Text($0.label).tag(NotificationScope?.some($0)) } }.pickerStyle(.navigationLink)
            if let reply {
                Button { editing = JSON([String: Any]()) } label: { Label("New reminder", systemImage: "plus") }
                if reply.reminders.list.isEmpty { Text("No reminders here.").foregroundColor(.muted) }
                ForEach(reply.reminders.list) { reminder in
                    HStack {
                        Button { editing = reminder } label: {
                            VStack(alignment: .leading, spacing: 3) {
                                Text(reminder.title.text).foregroundColor(.navy)
                                Text(JSON.joined(JSON(reminder.schedule.frequency.text.capitalized), reminder.schedule.time, by: " · ") + (reminder.nextAt.exists ? " · Next \(reminder.nextAt.pacificTime)" : "")).font(.footnote).foregroundColor(.muted)
                            }
                        }
                        Spacer()
                        Toggle("On", isOn: Binding(get: { reminder.enabled.bool }, set: { on in Task { await send(reminder, "/toggle", ["enabled": on]) } })).labelsHidden()
                    }
                    .swipeActions { Button("Delete", role: .destructive) { Task { await send(reminder, "/delete", [:]) } } }
                }
            }
        }
        .wavePage()
        .buttonStyle(.borderless)
        .overlay { if reply == nil, problem.isEmpty { ProgressView() } }
        .navigationTitle("Reminders").navigationBarTitleDisplayMode(.inline)
        .refreshable { await load() }
        .task(id: scope) { if scope == nil { scope = NotificationScope.preferred(context) } else { await load() } }
        .sheet(isPresented: Binding(get: { editing != nil }, set: { if !$0 { editing = nil } })) { NavigationStack { ReminderForm(reminder: editing ?? JSON(), scope: scope?.fields ?? [:]) { await load() } } }
    }

    private func load() async {
        guard let scope else { return }
        do {
            let latest = try await API.shared.load("/notification-admin-api?" + scope.query)
            guard !Task.isCancelled else { return }
            reply = latest
            problem = ""
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func send(_ reminder: JSON, _ path: String, _ fields: [String: Any]) async {
        do { _ = try await API.shared.load("/notification-admin-api/reminders/" + reminder.id + path, body: fields.merging(["revision": reminder.revision.int]) { $1 }); await load() }
        catch { problem = error.localizedDescription }
    }
}

private struct ReminderForm: View {
    @Environment(\.dismiss) private var dismiss
    var reminder: JSON
    var scope: [String: Any]
    var saved: () async -> Void
    @State private var title = ""
    @State private var text = ""
    @State private var frequency = "weekly"
    @State private var time = Calendar.current.date(bySettingHour: 9, minute: 0, second: 0, of: Date()) ?? Date()
    @State private var date = Date()
    @State private var weekdays: Set<Int> = [1]
    @State private var day = 1
    @State private var problem = ""
    @State private var busy = false
    @State private var ready = false

    private static func format(_ pattern: String) -> DateFormatter {
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.dateFormat = pattern
        return format
    }

    var body: some View {
        Form {
            Section {
                TextField("Title", text: $title)
                TextField("Message", text: $text, axis: .vertical).lineLimit(2...8)
            }
            Section {
                Picker("Repeats", selection: $frequency) { ForEach(["once", "daily", "weekly", "monthly"], id: \.self) { Text($0.capitalized).tag($0) } }
                if frequency == "once" { DatePicker("Date", selection: $date, displayedComponents: .date) }
                if frequency == "weekly" {
                    ForEach(0..<7, id: \.self) { number in
                        Toggle(Calendar.current.weekdaySymbols[number], isOn: Binding(get: { weekdays.contains(number) }, set: { if $0 { weekdays.insert(number) } else { weekdays.remove(number) } }))
                    }
                }
                if frequency == "monthly" { Stepper("Day \(day)", value: $day, in: 1...31) }
                DatePicker("Time", selection: $time, displayedComponents: .hourAndMinute)
            } footer: { Text("Times are in \(zone).") }
            if !problem.isEmpty { Notice(text: problem, error: true) }
        }
        .wavePage()
        .disabled(busy)
        .navigationTitle(reminder.id.isEmpty ? "New reminder" : "Edit reminder").navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) { Button("Save") { Task { await save() } }.disabled(busy || title.isEmpty || text.isEmpty) }
        }
        .onAppear(perform: fill)
    }

    private var zone: String { reminder.schedule.timeZone.text.isEmpty ? "America/Los_Angeles" : reminder.schedule.timeZone.text }

    private func fill() {
        guard !ready else { return }
        ready = true
        guard !reminder.id.isEmpty else { return }
        let schedule = reminder.schedule
        title = reminder.title.text
        text = reminder["body"].text
        frequency = schedule.frequency.text
        time = Self.format("HH:mm").date(from: schedule.time.text) ?? time
        date = Self.format("yyyy-MM-dd").date(from: schedule.date.text) ?? date
        if !schedule.weekdays.list.isEmpty { weekdays = Set(schedule.weekdays.list.map(\.int)) }
        if schedule.day.int > 0 { day = schedule.day.int }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        var schedule: [String: Any] = ["frequency": frequency, "time": Self.format("HH:mm").string(from: time), "timeZone": zone]
        if frequency == "once" { schedule["date"] = Self.format("yyyy-MM-dd").string(from: date) }
        if frequency == "weekly" { schedule["weekdays"] = weekdays.sorted() }
        if frequency == "monthly" { schedule["day"] = day }
        var body: [String: Any] = ["scope": scope, "title": title, "body": text, "schedule": schedule, "positions": reminder.positions.list.map(\.text),
                                   "category": reminder.category.text.isEmpty ? "custom" : reminder.category.text, "enabled": reminder.id.isEmpty ? true : reminder.enabled.bool]
        if !reminder.id.isEmpty { body["id"] = reminder.id; body["revision"] = reminder.revision.int }
        do {
            _ = try await API.shared.load("/notification-admin-api/reminders", body: body)
            await saved()
            dismiss()
        } catch { problem = error.localizedDescription }
    }
}
