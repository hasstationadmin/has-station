import SwiftUI

/// The page an email link or the sign-in page opens, over whatever is on screen.
struct LinkSheet: View {
    @EnvironmentObject private var session: Session
    var link: SiteLink

    var body: some View {
        NavigationStack {
            Group {
                switch link {
                case .password(let code): SetPasswordView(code: code)
                case .verify(let password, let verification): VerifyEmailView(passwordCode: password, verificationCode: verification)
                case .setup: SetupCodeView()
                case .resetPasskeys(let token): ResetPasskeysView(token: token)
                case .help: SignInHelpView()
                case .privacy: PrivacyView()
                }
            }
            .background(PageBackground())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { session.link = nil } } }
        }
    }
}

// MARK: - Can't Login?

private enum SignInIssue: String, CaseIterable, Identifiable {
    case password, changePassword = "change-password", welcome, verification = "verification-expired", passkey = "lost-passkey", email = "email-access", rebuild = "passkey-rebuild", other
    var id: String { rawValue }

    var title: String {
        switch self {
        case .password: return "I forgot my password"
        case .changePassword: return "Set or change my password"
        case .welcome: return "I haven't received my Welcome Email"
        case .verification: return "My email verification link has expired"
        case .passkey: return "I lost my passkey"
        case .email: return "I can't access my registered email"
        case .rebuild: return "Passkey recovery failed — recreate my login"
        case .other: return "I'm having another issue"
        }
    }
    var detail: String {
        switch self {
        case .password: return "Reset your password via email."
        case .changePassword: return "Create or change your password using an email link."
        case .welcome: return "Check your account and resend the Welcome Email."
        case .verification: return "Resend a fresh verification link first."
        case .passkey: return "Verify your employee details and registered email to reset passkeys."
        case .email: return "Request help with your email address."
        case .rebuild: return "Administrator identity verification is required. Employee profile retained."
        case .other: return "Contact your administrator for assistance."
        }
    }
    /// Solved by an email, without an administrator.
    var selfService: Bool { [.password, .changePassword, .welcome, .verification].contains(self) }
    var needsReason: Bool { ![.passkey, .rebuild].contains(self) }
}

struct SignInHelpView: View {
    @EnvironmentObject private var session: Session
    @State private var entry = ""

    var body: some View {
        List {
            Section("What do you need help with?") {
                ForEach(SignInIssue.allCases.filter { $0 != .rebuild }) { issue in
                    NavigationLink { if issue.selfService { EmailLinkForm(issue: issue) } else { AssistanceForm(issue: issue) } } label: {
                        VStack(alignment: .leading, spacing: 3) {
                            Text(issue.title).foregroundColor(.navy)
                            Text(issue.detail).font(.footnote).foregroundColor(.muted)
                        }
                    }
                }
            }
            Section {
                NavigationLink("Set up a new account with a code") { SetupCodeView() }
                HStack {
                    TextField("Paste a link from a HAS-Station email", text: $entry).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Button("Open") { if let link = pasted { session.link = link } }.disabled(pasted == nil).buttonStyle(.borderless)
                }
            } header: { Text("I have an email from HAS-Station") } footer: { if !entry.isEmpty, pasted == nil { Text("This is not a HAS-Station password, verification or passkey link.") } }
        }
        .scrollContentBackground(.hidden)
        .navigationTitle("Can't Login?")
    }

    private var pasted: SiteLink? {
        guard let link = URL(string: entry.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap(SiteLink.init), link != .help else { return nil }
        return link
    }
}

private struct EmailLinkForm: View {
    @EnvironmentObject private var session: Session
    var issue: SignInIssue
    @State private var email = ""
    @State private var problem = ""
    @State private var alreadyUsed = false
    @State private var sent = false
    @State private var busy = false

    private var text: String {
        switch issue {
        case .verification: return "Enter your registered email. We will send a fresh verification link first. Account recreation is only a fallback."
        case .changePassword: return "Enter your login email to create a password if you have not set one yet, or change your current password."
        case .welcome: return "Enter your registered email. We can resend the Welcome Email if the account is active and has not completed security setup."
        default: return "Enter your registered email address to request a password reset link."
        }
    }
    private var confirmation: String {
        switch issue {
        case .verification: return "If your account needs verification, a fresh link has been sent. If your email is already verified, return to sign in. Check your inbox and spam folder."
        case .changePassword: return "If this email address is registered, check your inbox and spam folder for a link to set or change your password."
        case .welcome: return "Your Welcome Email has been sent. Check your inbox and spam folder, then follow the steps in the email."
        default: return "If this email address is registered, check your inbox and spam folder for a password reset link."
        }
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                if sent {
                    Label("Check your email", systemImage: "checkmark.circle.fill").font(.title3.bold()).foregroundColor(.good)
                    Notice(text: confirmation)
                    Button("Back to sign in") { session.returnToSignIn("", email: email) }.buttonStyle(FilledButton())
                } else {
                    Notice(text: text)
                    TextField("Email address", text: $email).textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().modifier(InputBox())
                    Notice(text: problem, error: true)
                    if alreadyUsed { NavigationLink("Forgot password? Send a reset link") { EmailLinkForm(issue: .password) } }
                    Button { Task { await send() } } label: { if busy { ProgressView().tint(.white) } else { Text(issue == .welcome ? "Check account & resend" : issue == .verification ? "Resend verification email" : "Send link") } }
                        .buttonStyle(FilledButton()).disabled(busy || !email.contains("@"))
                }
                NavigationLink(issue == .verification ? "Still cannot verify? Request account recreation" : "Still need help? Request administrator assistance") {
                    AssistanceForm(issue: issue == .verification ? .verification : .other, email: email, reason: issue == .welcome ? "I have not received my Welcome Email." : issue == .verification ? "My email verification link has expired." : "I still need help signing in.")
                }
                .frame(minHeight: 44)
            }
            .card()
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle(issue == .verification ? "Resend verification" : issue == .welcome ? "Welcome Email" : issue == .changePassword ? "Set or change password" : "Reset your password")
        .onAppear { if email.isEmpty { email = session.email } }
    }

    private func send() async {
        busy = true
        defer { busy = false }
        problem = ""
        alreadyUsed = false
        do {
            _ = try await API.shared.data(issue == .verification ? "/login-support-api/verification" : issue == .welcome ? "/login-support-api/welcome" : "/auth-api/password-reset",
                                          body: ["email": email.trimmingCharacters(in: .whitespacesAndNewlines)], signedIn: false)
            sent = true
        } catch {
            alreadyUsed = (error as? APIError)?.code == "ACCOUNT_ALREADY_USED"
            problem = error.localizedDescription
        }
    }
}

/// Asks an administrator for help: the website's Account Recovery Request.
private struct AssistanceForm: View {
    @EnvironmentObject private var session: Session
    var issue: SignInIssue
    @State var email = ""
    @State var reason = ""
    @State private var name = ""
    @State private var station = ""
    @State private var account = ""
    @State private var eid = ""
    @State private var registered = ""
    @State private var problem = ""
    @State private var reference = ""
    @State private var busy = false
    /// The same request is sent again after a lost connection, so it is saved once.
    @State private var request = (id: UUID().uuidString.lowercased(), fields: [String: String]())

    private var text: String {
        switch issue {
        case .rebuild: return "If resetting passkeys did not resolve your login problem, an administrator will verify your identity before deleting and recreating the login. Your employee profile is retained and a new Welcome Email will be sent."
        case .passkey: return "We will match your email, station, account and EID, then send confirmation to your registered email. Confirm to reset old passkeys and set up a new one. Your name is for reference only."
        case .verification: return "We will check your details against your original account request. Eligible unverified accounts will be recreated automatically and receive a new Welcome Email. If the details cannot be verified, an administrator will review your request."
        default: return "Provide your details below. An administrator will verify your identity, review your request and follow up by email."
        }
    }
    private var ready: Bool {
        email.contains("@") && name.count >= 2 && station.count >= 2 && !account.isEmpty && !eid.isEmpty && (!issue.needsReason || reason.trimmingCharacters(in: .whitespacesAndNewlines).count >= 10)
    }

    var body: some View {
        Form {
            if reference.isEmpty { form } else {
                Section {
                    Label("Request submitted", systemImage: "checkmark.circle.fill").font(.headline).foregroundColor(.good)
                    Text(issue == .rebuild ? "An administrator will verify your identity before deleting and recreating your login. Your employee profile will be retained."
                         : issue == .passkey ? "If your registered details match, check your registered email for the confirmation link. Your passkeys are reset only after you confirm. Otherwise an administrator will assist."
                         : "We will check your details and email you with the next steps. Check your inbox and spam folder for a reply.")
                    LabeledContent("Reference", value: reference).textSelection(.enabled)
                }
                if issue == .passkey { NavigationLink("Passkey recovery did not work? Request login recreation") { AssistanceForm(issue: .rebuild, email: email) } }
                Button("Back to sign in") { session.returnToSignIn("") }
            }
        }
        .scrollContentBackground(.hidden)
        .background(PageBackground())
        .disabled(busy)
        .navigationTitle("Account Recovery").navigationBarTitleDisplayMode(.inline)
    }

    @ViewBuilder private var form: some View {
        Section { Text(text).font(.subheadline).foregroundColor(.muted) }
        Section {
            TextField("Email", text: $email).textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
            TextField("Full name", text: $name).textContentType(.name)
            TextField("Station, such as LAX", text: $station).textInputAutocapitalization(.characters).autocorrectionDisabled()
            TextField("Account, such as MU", text: $account).textInputAutocapitalization(.characters).autocorrectionDisabled()
            TextField("Employee ID (EID)", text: $eid).autocorrectionDisabled()
            if issue == .email { TextField("Registered email, if known", text: $registered).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled() }
        } footer: { Text(issue.needsReason ? "Use an email address you can check." : "Use your registered login email.") }
        if issue.needsReason {
            Section("Why can't you log in?") { TextField("Describe the issue and any error message. Do not include your password.", text: $reason, axis: .vertical).lineLimit(3...8) }
        }
        if !problem.isEmpty { Notice(text: problem, error: true) }
        Section {
            Button { Task { await send() } } label: { if busy { ProgressView() } else { Text("Submit request") } }.disabled(!ready)
            NavigationLink("Employee Privacy Notice") { PrivacyView() }
        } footer: { Text("We use these details only to verify your identity and resolve this request. We delete the request 180 days after it is closed.") }
    }

    private func send() async {
        var fields = ["issue": issue.rawValue, "email": email, "fullName": name, "station": station, "account": account, "eid": eid].mapValues { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        if issue.needsReason { fields["reason"] = reason.trimmingCharacters(in: .whitespacesAndNewlines) }
        if issue == .email { fields["registeredEmail"] = registered.trimmingCharacters(in: .whitespacesAndNewlines) }
        if !request.fields.isEmpty, request.fields != fields { request.id = UUID().uuidString.lowercased() }
        request.fields = fields
        busy = true
        defer { busy = false }
        problem = ""
        do {
            let reply = try await API.shared.load("/login-support-api/request", body: fields.merging(["requestId": request.id]) { $1 }, signedIn: false)
            guard reply.sent.bool else { throw APIError(message: "Your request could not be sent. Please try again.") }
            reference = reply.reference.text
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - First sign-in and passwords

/// The setup code of a Welcome Email leads to the first password.
struct SetupCodeView: View {
    @EnvironmentObject private var session: Session
    @State private var code = ""
    @State private var problem = ""
    @State private var busy = false
    @FocusState private var typing: Bool

    private var letters: String { String(code.uppercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber) }.prefix(8)) }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Set up your account").font(.title2.bold()).foregroundColor(.navy)
                Notice(text: "Enter the setup code from your Welcome Email, then choose your password.")
                TextField("XXXX-XXXX", text: $code)
                    .font(.system(size: 28, weight: .bold, design: .monospaced)).multilineTextAlignment(.center)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled().focused($typing).modifier(InputBox()).accessibilityLabel("Setup code")
                    .onChange(of: code) { _ in
                        let shown = letters.count > 4 ? letters.prefix(4) + "-" + letters.dropFirst(4) : Substring(letters)
                        if String(shown) != code { code = String(shown) }
                    }
                Notice(text: problem, error: true)
                Button { Task { await check() } } label: { if busy { ProgressView().tint(.white) } else { Text("Continue") } }.buttonStyle(FilledButton()).disabled(busy || letters.count != 8)
            }
            .card()
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle("Account setup")
        .onAppear { typing = true }
    }

    private func check() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            let reply = try await API.shared.load("/login-support-api/setup-code", body: ["code": code], signedIn: false)
            if reply.signIn.bool { return session.returnToSignIn("Your account is already set up. Please sign in.") }
            guard let next = URL(string: reply.passwordSetupUrl.text).flatMap(SiteLink.init), case .password = next else { throw APIError(message: "Unable to continue. Please use Can't Login?") }
            session.link = next
        } catch { problem = error.localizedDescription }
    }
}

struct SetPasswordView: View {
    @EnvironmentObject private var session: Session
    var code: String
    @State private var email: String?
    @State private var rules: [PasswordRule] = []
    @State private var password = ""
    @State private var again = ""
    @State private var visible = false
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Set your password").font(.title2.bold()).foregroundColor(.navy)
                if let email {
                    Notice(text: "Choose a new password for \(email).")
                    HStack {
                        Group { if visible { TextField("New password", text: $password) } else { SecureField("New password", text: $password) } }
                            .textContentType(.newPassword).textInputAutocapitalization(.never).autocorrectionDisabled()
                        Button(visible ? "Hide" : "Show") { visible.toggle() }.frame(minHeight: 44).accessibilityLabel(visible ? "Hide password" : "Show password")
                    }
                    .modifier(InputBox())
                    ForEach(rules) { rule in
                        let met = rule.test(password)
                        Label(rule.label, systemImage: met ? "checkmark.circle.fill" : "circle").font(.footnote).foregroundColor(met ? .good : .muted)
                    }
                    SecureField("Confirm password", text: $again).textContentType(.newPassword).modifier(InputBox())
                    if !again.isEmpty, again != password { Notice(text: "Passwords do not match.", error: true) }
                    Button { Task { await save() } } label: { if busy { ProgressView().tint(.white) } else { Text("Save password") } }
                        .buttonStyle(FilledButton()).disabled(busy || password != again || !rules.allSatisfy { $0.test(password) })
                } else if problem.isEmpty { HStack(spacing: 12) { ProgressView(); Text("Checking your link…").foregroundColor(.muted) } }
                Notice(text: problem, error: true)
                if email == nil, !problem.isEmpty { Button("Try again") { Task { await check() } }.buttonStyle(OutlineButton()) }
            }
            .card()
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle("Password")
        .task { await check() }
    }

    private func check() async {
        problem = ""
        do {
            rules = try await API.shared.passwordRules()
            guard let found = try await API.shared.passwordLinkEmail(code) else { return expired() }
            email = found
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }

    private func save() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            guard try await API.shared.savePassword(password, code: code) else { return expired() }
            session.returnToSignIn("Your password is saved. Sign in with your new password.", email: email ?? "")
        } catch { problem = error.localizedDescription }
    }

    private func expired() {
        if session.stage == .signedIn { email = nil; problem = "This link has expired or was already used. Request a new link." }
        else { session.returnToSignIn("This link has expired or was already used. Request a new link, or sign in if you already set your password.") }
    }
}

private struct VerifyEmailView: View {
    @EnvironmentObject private var session: Session
    var passwordCode: String
    var verificationCode: String
    @State private var ready = false
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Complete verification").font(.title2.bold()).foregroundColor(.navy)
                if ready {
                    Notice(text: "Your email is ready to verify. Continue to set your password.")
                    Button { Task { await check(complete: true) } } label: { if busy { ProgressView().tint(.white) } else { Text("Verify and continue") } }.buttonStyle(FilledButton()).disabled(busy)
                } else if problem.isEmpty { HStack(spacing: 12) { ProgressView(); Text("Checking your link…").foregroundColor(.muted) } }
                Notice(text: problem, error: true)
                if !ready, !problem.isEmpty { Button("Try again") { Task { await check(complete: false) } }.buttonStyle(OutlineButton()) }
            }
            .card()
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle("Verify email")
        .task { await check(complete: false) }
    }

    private func check(complete: Bool) async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            let reply = try await API.shared.load("/login-support-api/complete-verification", body: ["passwordCode": passwordCode, "verificationCode": verificationCode, "complete": complete], signedIn: false)
            if reply.verified.bool, reply.signIn.bool { return session.returnToSignIn("Your email is verified. Please sign in.") }
            if reply.verified.bool {
                guard let next = URL(string: reply.passwordSetupUrl.text).flatMap(SiteLink.init), case .password = next else { throw APIError(message: "Unable to continue. Please use Can't Login?") }
                session.link = next
                return
            }
            ready = true
        } catch let error as APIError where error.status == 400 {
            session.returnToSignIn("This link has expired or was already used. Please sign in, or use Can't Login? for a new link.")
        } catch { if !Task.isCancelled { problem = error.localizedDescription } }
    }
}

private struct ResetPasskeysView: View {
    @EnvironmentObject private var session: Session
    var token: String
    @State private var problem = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Reset your passkeys").font(.title2.bold()).foregroundColor(.navy)
                Notice(text: "Confirm to remove your old passkeys and sign out existing sessions. Then sign in with your existing password and create a new passkey.")
                Notice(text: problem, error: true)
                Button { Task { await reset() } } label: { if busy { ProgressView().tint(.white) } else { Text("Reset passkeys") } }.buttonStyle(FilledButton()).disabled(busy)
                NavigationLink("Still unable to sign in? Request login recreation") { AssistanceForm(issue: .rebuild) }.frame(minHeight: 44)
            }
            .card()
            .padding(16)
        }
        .background(PageBackground())
        .navigationTitle("Passkeys")
    }

    private func reset() async {
        busy = true
        defer { busy = false }
        problem = ""
        do {
            let reply = try await API.shared.load("/login-support-api/passkey-confirm", body: ["token": token], signedIn: false)
            guard reply.reset.bool else { throw APIError(message: "Unable to reset passkeys. Please try again.") }
            session.returnToSignIn("Passkeys reset. Sign in with your existing password and create a new passkey.")
        } catch { problem = error.localizedDescription }
    }
}

// MARK: - Privacy

/// The website's Employee Privacy Notice as native text: the copy inside the app, replaced by the current one when online.
struct PrivacyView: View {
    @State private var blocks: [NoticeBlock] = Bundle.main.url(forResource: "privacy", withExtension: "html", subdirectory: "Site").flatMap { try? String(contentsOf: $0, encoding: .utf8) }.map(NoticeBlock.read) ?? []

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 14) {
                ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in row(block) }
                if blocks.isEmpty { ProgressView().frame(maxWidth: .infinity, minHeight: 200) }
            }
            .textSelection(.enabled)
            .padding(20)
        }
        .background(PageBackground())
        .navigationTitle("Privacy Notice").navigationBarTitleDisplayMode(.inline)
        .task {
            guard let page = try? await API.shared.data("/privacy", signedIn: false) else { return }
            let current = NoticeBlock.read(String(decoding: page, as: UTF8.self))
            if !current.isEmpty { blocks = current }
        }
    }

    @ViewBuilder private func row(_ block: NoticeBlock) -> some View {
        switch block.kind {
        case .title: text(block.parts[0]).font(.title2.bold()).foregroundColor(.navy).accessibilityAddTraits(.isHeader)
        case .heading: text(block.parts[0]).font(.headline).foregroundColor(.navy).padding(.top, 10).accessibilityAddTraits(.isHeader)
        case .text: text(block.parts[0]).font(.subheadline)
        case .bullet: HStack(alignment: .firstTextBaseline, spacing: 8) { Text("•"); text(block.parts[0]) }.font(.subheadline)
        case .row:
            VStack(alignment: .leading, spacing: 4) {
                ForEach(Array(block.parts.enumerated()), id: \.offset) { index, part in text(part).font(index == 0 ? .subheadline.bold() : .footnote).foregroundColor(index == 0 ? .navy : .muted) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(12)
            .background(Color.white.opacity(0.7), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
    }

    private func text(_ markdown: String) -> Text { Text((try? AttributedString(markdown: markdown)) ?? AttributedString(markdown)) }
}
