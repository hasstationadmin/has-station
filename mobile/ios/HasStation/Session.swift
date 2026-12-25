import SwiftUI

struct Profile: Codable, Equatable {
    var name: String?
    var nickname: String?
    var station: String?
    var account: String?
    var position: String?
    var email: String?
    var companyEmail: String?
    var phone: String?
    var avatar: String?
    var pbbId: String?
    var pbbExpiry: String?
    var pbbMscId: String?
    var pbbMscExpiry: String?
    var homeModules: [String: Bool]?
    var canViewForm: Bool?

    var shortName: String { [nickname, name].compactMap { $0 }.first { !$0.isEmpty } ?? "" }
    var initials: String { shortName.split(separator: " ").prefix(2).compactMap { $0.first.map(String.init) }.joined().uppercased() }
}

struct ProfileReply: Codable {
    var state: String
    var revision: Int?
    var profile: Profile?
    var accounts: [Workspace]?
}

struct WorkspaceReply: Codable {
    var accounts: [Workspace]
    var main: Workspace?
}

struct ReportContext: Codable, Equatable {
    var canChecklist: Bool?
    var canEpn: Bool?
    var canDashboard: Bool?
    var permissions: [String: Bool]?
    var canReport: Bool { canDashboard == true || ReportKind.groups.flatMap(\.kinds).contains { permissions?[$0.rawValue] == true } }
}

struct SignInState: Codable, Equatable {
    var verified: Bool?
    var enrolled: Bool?
    var passwordOnly: Bool?
    var passwordEnrollmentAllowed: Bool?
    var enrollmentApproved: Bool?
    var emailCodeAvailable: Bool?
    var needsReauthentication: Bool?
    /// The passkeys the server knows for this account, on any device.
    var credentialIds: [String]?
    var canCreatePasskey: Bool { passwordEnrollmentAllowed == true || enrolled != true && enrollmentApproved == true }
}

/// Who is signed in, and every step of signing in and out.
@MainActor
final class Session: ObservableObject {
    enum Stage: Equatable { case starting, signIn, verify(SignInState), signedIn }

    /// A page opened from an email, or from the sign-in page.
    @Published var link: SiteLink?
    /// An account the server limits to the QA pages.
    @Published var qaOnly = false
    /// Who the owner is looking at the app as: a role, or an employee (with their name and role).
    @Published var previewRole: RolePreview?
    @Published var previewPerson: JSON?
    @Published var stage = Stage.starting
    @Published var busy = false
    @Published var message = ""
    @Published var messageIsError = false
    @Published var askForCode = false
    @Published var codeMessage = ""
    @Published var email = ""

    @Published var profileReply: ProfileReply?
    @Published var profileError = ""
    @Published var workspaces: [Workspace] = []
    @Published var workspace: Workspace?
    @Published var report: ReportContext?
    @Published private(set) var access = JSON()
    @Published private(set) var pbbAccess = JSON()

    private let api = API.shared
    private var lastActivity = Date.distantPast
    private var watcher: Task<Void, Never>?
    private var passkeySaved: Bool {
        get { UserDefaults.standard.bool(forKey: "passkey-saved") }
        set { UserDefaults.standard.set(newValue, forKey: "passkey-saved") }
    }
    /// The passkeys that worked on this iPhone.
    private var passkeyIDs: [String] {
        get { UserDefaults.standard.stringArray(forKey: "passkey-ids") ?? [] }
        set { UserDefaults.standard.set(newValue, forKey: "passkey-ids") }
    }
    /// Face ID was tried after the password and did not work, so setting it up again is offered.
    @Published private(set) var faceIDFailed = false

    private func remember(_ response: [String: Any]) {
        passkeySaved = true
        if let id = response["id"] as? String, !passkeyIDs.contains(id) { passkeyIDs.append(id) }
    }

    /// Whether this iPhone already has a passkey of the account that is signing in.
    func hasFaceID(_ state: SignInState) -> Bool {
        guard state.enrolled == true else { return false }
        // Older versions only noted that some passkey was saved.
        return passkeyIDs.isEmpty ? passkeySaved : state.credentialIds?.contains(where: passkeyIDs.contains) == true
    }

    var profile: Profile? { profileReply?.profile }

    init() {
        api.onSignedOut = { [weak self] in self?.lock("Your session ended. Please sign in again.") }
    }

    private func show(_ text: String, error: Bool = false) {
        message = text
        messageIsError = error
    }

    private func perform(_ work: () async throws -> Void) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        do { try await work() }
        catch is Passkey.Cancelled { show("Face ID was cancelled. Try again, or choose another sign-in method.") }
        catch let error as APIError {
            if ["REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(error.code) {
                stage = .signIn
                show("Enter your email and password again.", error: true)
            } else { show(error.message, error: true) }
        } catch { show("Unable to connect. Please try again.", error: true) }
    }

    // MARK: Signing in

    func start() async {
        guard stage == .starting else { return }
        #if DEBUG
        if let demo = Demo.screen {
            if Demo.step.hasPrefix("verify") {
                passkeyIDs = Demo.step == "verify" ? ["demo"] : ["other"]
                stage = .verify(SignInState(enrolled: true, passwordEnrollmentAllowed: true, emailCodeAvailable: true, credentialIds: ["demo"]))
            } else if demo == "login" { stage = .signIn; link = Demo.links[Demo.step] } else { await enter() }
            return
        }
        #endif
        if api.hasSavedLogin {
            do {
                let state = try await status()
                if state.verified == true { return await enter() }
            } catch let error as APIError where error.code == "NETWORK" {
                stage = .signIn
                return show(error.message, error: true)
            } catch {}
        }
        stage = .signIn
        if passkeySaved { await signInWithPasskey() }
    }

    private func status() async throws -> SignInState { try await api.get(SignInState.self, "/auth-api/status") }

    func signInWithPasskey() async {
        await perform {
            show("")
            let request = try await api.json("/auth-api/login/options", body: [:], signedIn: false)
            let response = try await Passkey.signIn(request["options"] as? [String: Any] ?? [:])
            let result: [String: Any]
            do { result = try await api.json("/auth-api/login/verify", body: ["requestId": request["requestId"] ?? "", "response": response], signedIn: false) }
            catch let error as APIError where error.code == "PASSKEY_NOT_REGISTERED" {
                passkeySaved = false
                passkeyIDs.removeAll { $0 == response["id"] as? String }
                throw APIError(message: "This passkey is no longer linked. Sign in with your password, then set up Face ID again.")
            }
            guard let token = result["customToken"] as? String else { throw APIError(message: "Unable to sign in with this passkey.") }
            try await api.signIn(customToken: token)
            remember(response)
            try await continueSignIn()
        }
    }

    func signIn(password: String) async {
        await perform {
            show("Checking sign-in…")
            let resolved = try await api.json("/auth-api/resolve-login", body: ["identifier": email.trimmingCharacters(in: .whitespacesAndNewlines)], signedIn: false)
            try await api.signIn(email: resolved["email"] as? String ?? email, password: password)
            try await continueSignIn()
        }
    }

    private func continueSignIn() async throws {
        do {
            let state = try await status()
            if state.verified == true { return await enter() }
            if state.needsReauthentication == true { throw APIError(message: "", code: "REAUTH_REQUIRED") }
            show(state.enrolled == true || state.canCreatePasskey || state.emailCodeAvailable == true ? "" : "Contact your administrator to verify your employee identity and authorize first-time setup.")
            faceIDFailed = false
            stage = .verify(state)
        } catch let error as APIError where error.code == "EMAIL_VERIFICATION_REQUIRED" {
            let address = email.trimmingCharacters(in: .whitespacesAndNewlines)
            let resolved = try? await api.json("/auth-api/resolve-login", body: ["identifier": address], signedIn: false)
            try await api.json("/login-support-api/verification", body: ["email": resolved?["email"] as? String ?? address], signedIn: false)
            show("Verification email sent. Check your inbox and spam folder, then sign in again.")
        }
    }

    /// Some replies carry a new token that replaces the current sign-in.
    private func verifyStep(_ path: String, _ body: [String: Any]) async throws {
        let reply = try await api.json("/auth-api" + path, body: body)
        if let token = reply["customToken"] as? String { try await api.signIn(customToken: token) }
    }

    /// Also used before sensitive steps, when the server asks for Face ID again.
    func confirmPasskey() async throws {
        let request = try await api.json("/auth-api/authenticate/options", body: [:])
        let response: [String: Any]
        do { response = try await Passkey.signIn(request["options"] as? [String: Any] ?? [:]) }
        catch is Passkey.Cancelled where stage == .signedIn { throw APIError(message: "Face ID was cancelled. Please try again.") }
        try await verifyStep("/authenticate/verify", ["requestId": request["requestId"] ?? "", "response": response])
        remember(response)
    }

    func usePasskey() async {
        await perform {
            do { try await confirmPasskey() } catch { faceIDFailed = true; throw error }
            await enter()
        }
    }

    private func register(_ path: String) async throws {
        let request = try await api.json("/auth-api" + path + "/options", body: [:])
        let response = try await Passkey.create(request["options"] as? [String: Any] ?? [:])
        try await verifyStep(path + "/verify", ["requestId": request["requestId"] ?? "", "response": response, "name": "iPhone app"])
        remember(response)
    }

    /// Adds this iPhone from the security page, after sign-in.
    func addPasskey() async throws { try await register("/register") }

    func createPasskey(_ state: SignInState) async {
        await perform {
            try await register(state.passwordEnrollmentAllowed == true ? "/device/register" : "/register")
            await enter()
        }
    }

    func sendCode() async {
        await perform {
            codeMessage = ""
            do { try await api.json("/auth-api/email-code/send", body: [:]) }
            catch let error as APIError where error.code == "EMAIL_CODE_RATE_LIMIT" { codeMessage = error.message }
            askForCode = true
        }
    }

    func verify(code: String) async {
        guard !busy else { return }
        busy = true
        defer { busy = false }
        codeMessage = "Verifying…"
        do {
            try await verifyStep("/email-code/verify", ["code": code])
            askForCode = false
            await enter()
        } catch let error as APIError {
            if ["REAUTH_REQUIRED", "PASSKEY_REQUIRED"].contains(error.code) {
                askForCode = false
                stage = .signIn
                show("Enter your email and password again, then request a new code.", error: true)
            } else { codeMessage = error.message }
        } catch { codeMessage = "Unable to verify. Please try again." }
    }

    private func enter() async {
        show("")
        stage = .signedIn
        lastActivity = Date()
        watch()
        await loadProfile()
        await Push.shared.start()
    }

    // MARK: Staying signed in

    /// Any touch keeps the server session alive, at most one request every 45 seconds.
    func touched() {
        guard stage == .signedIn, Date().timeIntervalSince(lastActivity) >= 45 else { return }
        lastActivity = Date()
        Task {
            do { try await api.json("/auth-api/activity", body: [:]) }
            catch let error as APIError where error.status == 401 { lock("Signed out after a period of inactivity. Please sign in again.") }
            catch {}
        }
    }

    func check() async {
        guard stage == .signedIn else { return }
        do { if try await status().verified != true { lock("Your session ended. Please sign in again.") } }
        catch let error as APIError where error.status == 401 { lock("Your session ended. Please sign in again.") }
        catch {}
    }

    private func watch() {
        watcher?.cancel()
        watcher = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: 30_000_000_000)
                guard !Task.isCancelled else { return }
                await self?.check()
            }
        }
    }

    /// Which pages this person may open, as the website's menu asks it, and their Jet Bridge rights for the chosen account.
    func loadAccess() async {
        guard profileReply != nil else { return }
        async let menu = try? api.load("/navigation-api/access?qa=1")
        async let context = try? api.load("/has-pbb-api/context")
        let (first, second) = await (menu, context)
        guard !Task.isCancelled else { return }
        access = first ?? access
        pbbAccess = second ?? JSON()
        if access.organization.body.canAccess.bool, let people = try? await api.load("/organization-api"), !Task.isCancelled { Nicknames.shared.learn(people.employees.list) }
    }

    private func clear() {
        access = JSON()
        pbbAccess = JSON()
        watcher?.cancel()
        Push.shared.signedOut()
        Nicknames.shared.forget()
        api.forgetLogin()
        askForCode = false
        profileReply = nil
        qaOnly = false
        previewRole = nil
        previewPerson = nil
        profileError = ""
        workspaces = []
        workspace = nil
        report = nil
        stage = .signIn
    }

    private func lock(_ text: String) {
        guard stage == .signedIn else { return }
        clear()
        show(text)
    }

    /// Emails the person signed in a link to set or change their password.
    func sendPasswordLink() async throws {
        guard let address = api.signInEmail else { throw APIError(message: "Your login email is not available. Please sign in again.") }
        _ = try await api.data("/auth-api/password-reset", body: ["email": address], signedIn: false)
    }

    func signOut() async {
        await Push.shared.stop()
        Push.shared.askNextTime()
        _ = try? await api.json("/auth-api/logout", body: [:])
        clear()
        show("")
    }

    // MARK: Profile and account

    func loadProfile() async {
        profileError = ""
        do {
            let mode = try? await api.json("/account-mode-api")
            qaOnly = mode?["qaOnly"] as? Bool == true
            if qaOnly { return }
            let reply = try await api.get(ProfileReply.self, "/profile-api")
            profileReply = reply
            guard reply.state == "ready" else { return }
            let list = try await api.get(WorkspaceReply.self, "/profile-api/workspace")
            workspaces = list.accounts
            let saved = previewing ? nil : UserDefaults.standard.data(forKey: "workspace").flatMap { try? JSONDecoder().decode(Workspace.self, from: $0) }
            await choose(list.accounts.first { $0 == saved } ?? list.main ?? list.accounts.first)
        } catch { profileError = error.localizedDescription }
    }

    func choose(_ next: Workspace?) async {
        workspace = next
        api.workspace = next
        if !previewing { UserDefaults.standard.set(try? JSONEncoder().encode(next), forKey: "workspace") }
        report = nil
        let result = try? await api.get(ReportContext.self, "/has-report-api/context")
        if workspace == next { report = result }
    }

    // MARK: Looking at the app as someone else (owner only, read-only)

    var previewing: Bool { previewRole != nil || previewPerson != nil }
    var previewTitle: String { previewPerson.map { JSON.joined($0.name, $0.role, by: " · ") } ?? previewRole?.name ?? "" }

    func preview(person: JSON) async {
        previewRole = nil
        previewPerson = person
        api.previewEmployee = person.id
        await previewChanged()
    }

    func preview(role: RolePreview) async {
        let hadPerson = previewPerson != nil
        previewPerson = nil
        previewRole = role
        api.previewEmployee = nil
        api.previewing = true
        if hadPerson { await previewChanged() }
    }

    func endPreview() async {
        previewRole = nil
        previewPerson = nil
        api.previewEmployee = nil
        await previewChanged()
    }

    private func previewChanged() async {
        api.previewing = previewing
        access = JSON()
        pbbAccess = JSON()
        profileReply = nil
        workspaces = []
        workspace = nil
        api.workspace = nil
        report = nil
        await loadProfile()
    }

    // MARK: Links from emails

    func open(_ url: URL) { if let next = SiteLink(url) { link = next } }

    /// After a password was set or an unusable link was opened: back to sign-in.
    func returnToSignIn(_ text: String, email address: String = "") {
        link = nil
        guard stage != .signedIn else { return }
        if !address.isEmpty { email = address }
        show(text)
    }

    func link(to account: Workspace) async throws {
        try await api.json("/profile-api/select-account", body: ["revision": profileReply?.revision ?? 0, "station": account.station, "account": account.account])
        await loadProfile()
    }

    func saveProfile(nickname: String, email: String, avatar: String?) async throws {
        var body: [String: Any] = ["revision": profileReply?.revision ?? 0, "nickname": nickname, "email": email]
        if let avatar { body["avatar"] = avatar }
        profileReply = try await api.get(ProfileReply.self, "/profile-api", body: body)
    }
}
