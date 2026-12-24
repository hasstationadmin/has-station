import SwiftUI

struct LoginView: View {
    @EnvironmentObject private var session: Session
    @State private var password = ""
    @State private var visible = false
    @FocusState private var focus: Field?
    private enum Field { case email, password }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                Image("Logo").resizable().scaledToFit().frame(width: 150).padding(.top, 14).accessibilityLabel("Hallmark Aviation Services")
                HStack(spacing: 14) {
                    shortLine
                    Text("EMPLOYEE PORTAL").font(.system(size: 11.5, weight: .semibold)).tracking(3.4).foregroundColor(.navy).fixedSize()
                    shortLine
                }
                .padding(.top, 22)
                if case .verify(let state) = session.stage { VerifyPanel(state: state).padding(.top, 24) } else { form }
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 24)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(PageBackground())
        .sheet(isPresented: $session.askForCode) { CodeSheet() }
    }

    private var form: some View {
        VStack(spacing: 0) {
            Text("Sign in").font(.system(size: 40, weight: .semibold)).tracking(-0.8).foregroundColor(.navy).padding(.top, 8).accessibilityAddTraits(.isHeader)
            Text("Welcome to Hallmark").font(.system(size: 16)).foregroundColor(.navy).padding(.top, 2)
            passkey.padding(.top, 20)
            HStack(spacing: 18) { line; Text("OR").font(.system(size: 13, weight: .medium)).foregroundColor(.navy); line }.padding(.horizontal, 20).padding(.vertical, 14)
            VStack(spacing: 0) {
                fields
                if !session.message.isEmpty { Notice(text: session.message, error: session.messageIsError).padding(.top, 12) }
                Button(action: submit) { if session.busy { ProgressView().tint(.white) } else { Text("Sign in") } }
                    .buttonStyle(FilledButton()).allowsHitTesting(!session.busy).padding(.top, 20)
                help.padding(.top, 18)
                Button { session.link = .privacy } label: { Text("Privacy Notice").underline().font(.system(size: 12)).foregroundColor(.navy).frame(minHeight: 40) }
            }
            .card(18)
        }
    }

    private var passkey: some View {
        Button { Task { await session.signInWithPasskey() } } label: {
            HStack(spacing: 14) {
                Image(systemName: "faceid").font(.system(size: 31, weight: .regular)).foregroundColor(.brand).frame(width: 42)
                Rectangle().fill(Color(hex: 0xA9BDD6)).frame(width: 1, height: 48)
                VStack(alignment: .leading, spacing: 3) {
                    Text("Face ID / device passcode").font(.system(size: 15, weight: .semibold)).foregroundColor(.navy)
                    Text("Use your passkey with Face ID, Touch ID, or your device passcode.").font(.system(size: 12)).foregroundColor(.navy.opacity(0.85)).multilineTextAlignment(.leading)
                }
                Spacer(minLength: 0)
            }
            .frame(minHeight: 56).padding(.leading, 12).card(18).contentShape(Rectangle())
        }
        .buttonStyle(.plain).disabled(session.busy)
    }

    private var fields: some View {
        VStack(alignment: .leading, spacing: 7) {
            label("Email address")
            HStack(spacing: 10) {
                Image(systemName: "person").foregroundColor(.navy).frame(width: 22)
                TextField("Enter your email address", text: $session.email)
                    .textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .focused($focus, equals: .email).submitLabel(.next).onSubmit { focus = .password }
            }
            .modifier(LoginField())
            label("Password").padding(.top, 8)
            HStack(spacing: 10) {
                Image(systemName: "lock").foregroundColor(.navy).frame(width: 22)
                Group { if visible { TextField("Enter your password", text: $password) } else { SecureField("Enter your password", text: $password) } }
                    .textContentType(.password).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .focused($focus, equals: .password).submitLabel(.go).onSubmit(submit)
                Button { visible.toggle() } label: {
                    HStack(spacing: 6) { Image(systemName: visible ? "eye.slash" : "eye"); Text(visible ? "Hide" : "Show") }.font(.system(size: 13, weight: .medium)).foregroundColor(.navy)
                }
                .frame(minHeight: 44).accessibilityLabel(visible ? "Hide password" : "Show password")
            }
            .modifier(LoginField())
        }
    }

    private var help: some View {
        HStack(spacing: 0) {
            helpButton("Enter setup code", "lock", .setup)
            Rectangle().fill(Color(hex: 0xA9BDD6)).frame(width: 1, height: 20)
            helpButton("Can't Login?", "headphones", .help)
        }
    }

    private func helpButton(_ title: String, _ icon: String, _ target: SiteLink) -> some View {
        Button { session.link = target } label: {
            HStack(spacing: 8) { Image(systemName: icon).font(.system(size: 17)); Text(title).font(.system(size: 13, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.85) }
                .foregroundColor(.navy).frame(maxWidth: .infinity, minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func label(_ text: String) -> some View { Text(text).font(.system(size: 13, weight: .semibold)).foregroundColor(.navy) }
    private var shortLine: some View { Rectangle().fill(Color(hex: 0x2F4A75)).frame(width: 36, height: 1) }
    private var line: some View { Rectangle().fill(Color(hex: 0x5F7699)).frame(height: 1) }

    private func submit() {
        guard !session.busy, !session.email.isEmpty, !password.isEmpty else { return }
        focus = nil
        let entered = password
        password = ""
        Task { await session.signIn(password: entered) }
    }
}

private struct LoginField: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(.horizontal, 14).frame(height: 48)
            .background(Color.white.opacity(0.55), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 10, style: .continuous).stroke(Color(hex: 0x9FB4CE), lineWidth: 1))
    }
}

/// After the password: Face ID, a new passkey, or a code by email.
private struct VerifyPanel: View {
    @EnvironmentObject private var session: Session
    var state: SignInState
    /// Face ID was already set up here, so only one Face ID button is shown.
    private var ready: Bool { session.hasFaceID(state) }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Verify it's you").font(.title2.bold()).foregroundColor(.navy)
            Text("Your password is correct. Choose one more step to finish signing in.").font(.subheadline).foregroundColor(.muted)
            if ready || !state.canCreatePasskey {
                if state.enrolled == true { Button { Task { await session.usePasskey() } } label: { Label("Continue with Face ID", systemImage: "faceid") }.buttonStyle(FilledButton()) }
            } else {
                Button { Task { await session.createPasskey(state) } } label: { Label("Set up Face ID on this iPhone", systemImage: "faceid") }.buttonStyle(FilledButton())
            }
            if state.emailCodeAvailable == true { Button { Task { await session.sendCode() } } label: { Text("Email me a verification code").frame(maxWidth: .infinity) }.buttonStyle(OutlineButton()) }
            Notice(text: session.message, error: session.messageIsError)
            if ready, session.faceIDFailed, state.canCreatePasskey {
                Button("Set up Face ID again") { Task { await session.createPasskey(state) } }.frame(maxWidth: .infinity, minHeight: 44)
            } else if !ready, state.canCreatePasskey, state.enrolled == true {
                Button("Use a passkey I already have") { Task { await session.usePasskey() } }.frame(maxWidth: .infinity, minHeight: 44)
            }
            Button("Back to sign in") { Task { await session.signOut() } }.frame(maxWidth: .infinity, minHeight: 44)
        }
        .disabled(session.busy)
        .card()
    }
}

private struct CodeSheet: View {
    @EnvironmentObject private var session: Session
    @State private var code = ""
    @FocusState private var typing: Bool

    var body: some View {
        VStack(spacing: 18) {
            Text("Enter verification code").font(.title2.bold()).foregroundColor(.navy)
            Text("We sent a 6-digit code to your email. It can take a minute to arrive. Check spam too.").font(.subheadline).foregroundColor(.muted).multilineTextAlignment(.center)
            TextField("000000", text: $code)
                .font(.system(size: 34, weight: .bold, design: .monospaced)).multilineTextAlignment(.center)
                .keyboardType(.numberPad).textContentType(.oneTimeCode).focused($typing).modifier(InputBox()).accessibilityLabel("6-digit verification code")
                .onChange(of: code) { text in
                    let digits = String(text.filter { $0.isASCII && $0.isNumber }.prefix(6))
                    if digits != text { code = digits }
                }
            Notice(text: session.codeMessage)
            Button("Verify and sign in") { Task { await session.verify(code: code) } }.buttonStyle(FilledButton()).disabled(code.count != 6 || session.busy)
            Button("Send a new code") { code = ""; Task { await session.sendCode() } }.buttonStyle(OutlineButton()).disabled(session.busy)
            Button("Cancel") { session.askForCode = false }.frame(minHeight: 44)
            Spacer()
        }
        .padding(24).padding(.top, 12)
        .background(PageBackground())
        .onAppear { typing = true }
        .presentationDetents([.large])
    }
}
