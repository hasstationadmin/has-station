import CryptoKit
import LocalAuthentication

/// This iPhone's own sign-in key. It never leaves the Secure Enclave and signs only after Face ID, Touch ID or
/// the device passcode, so signing in shows just the Face ID check and not the system's passkey sheet.
enum FaceKey {
    struct Saved: Codable, Equatable { var id: String, user: String, key: Data }

    private static let item = "face-keys"

    /// Newest first: the first one signs in from the login page.
    static var saved: [Saved] {
        get { Keychain.read(item).flatMap { try? JSONDecoder().decode([Saved].self, from: Data($0.utf8)) } ?? [] }
        set { Keychain.write(item, newValue.isEmpty ? nil : (try? JSONEncoder().encode(newValue)).flatMap { String(data: $0, encoding: .utf8) }) }
    }

    static func saved(among ids: [String]) -> Saved? { saved.first { ids.contains($0.id) } }
    static func forget(_ id: String) { saved.removeAll { $0.id == id } }
    /// The new key works, so older ones of the same person are not needed.
    static func keep(_ id: String) {
        guard let key = saved.first(where: { $0.id == id }) else { return }
        saved = [key] + saved.filter { $0.user != key.user }
    }
    static func use(_ key: Saved) { if saved.first != key { saved = [key] + saved.filter { $0.id != key.id } } }

    static func create(_ options: [String: Any]) async throws -> [String: Any] {
        guard SecureEnclave.isAvailable else { throw APIError(message: "This device cannot save a Face ID sign-in. Use an emailed code instead.") }
        guard let user = (options["user"] as? [String: Any])?["id"] as? String, let challenge = options["challenge"] as? String,
              let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, [.privateKeyUsage, .userPresence], nil)
        else { throw APIError(message: "Unable to set up Face ID. Please try again.") }
        let context = try await confirm(access, "Set up Face ID sign-in")
        let key: SecureEnclave.P256.Signing.PrivateKey
        do { key = try SecureEnclave.P256.Signing.PrivateKey(accessControl: access, authenticationContext: context) }
        catch { throw APIError(message: "Unable to set up Face ID. Turn on a device passcode in iPhone Settings, then try again.") }
        let id = Data((0..<32).map { _ in UInt8.random(in: .min ... .max) })
        let entry = Saved(id: id.base64URL, user: user, key: key.dataRepresentation)
        saved = [entry] + saved
        return reply(entry.id, [
            "clientDataJSON": KeyReply.client("webauthn.create", challenge, API.origin).base64URL,
            "attestationObject": KeyReply.registration(site: site(options, "rp"), id: id, point: key.publicKey.x963Representation).base64URL,
            "transports": ["internal"],
        ])
    }

    static func signIn(_ entry: Saved, _ options: [String: Any]) async throws -> [String: Any] {
        guard let challenge = options["challenge"] as? String,
              let access = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, [.privateKeyUsage, .userPresence], nil)
        else { throw APIError(message: "Unable to start Face ID. Please try again.") }
        let context = try await confirm(access, "Sign in to HAS-Station")
        let client = KeyReply.client("webauthn.get", challenge, API.origin)
        let data = KeyReply.signIn(site: site(options, ""))
        let stored = entry.key
        let signed = data + Data(SHA256.hash(data: client))
        do {
            // Off the main thread: the Secure Enclave may ask again and would block the page.
            let signature = try await Task.detached {
                try SecureEnclave.P256.Signing.PrivateKey(dataRepresentation: stored, authenticationContext: context).signature(for: signed).derRepresentation
            }.value
            return reply(entry.id, ["clientDataJSON": client.base64URL, "authenticatorData": data.base64URL, "signature": signature.base64URL, "userHandle": entry.user])
        } catch {
            // Turning off the device passcode destroys the key; after the password it can be set up again.
            throw APIError(message: "Face ID sign-in did not work on this iPhone. Sign in with your password, then set up Face ID again.")
        }
    }

    private static func site(_ options: [String: Any], _ group: String) -> Data {
        let name = (options[group] as? [String: Any])?["id"] as? String ?? options["rpId"] as? String ?? "has-station.com"
        return Data(SHA256.hash(data: Data(name.utf8)))
    }

    private static func confirm(_ access: SecAccessControl, _ reason: String) async throws -> LAContext {
        let context = LAContext()
        do {
            try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, Error>) in
                context.evaluateAccessControl(access, operation: .useKeySign, localizedReason: reason) { ok, error in
                    if ok { done.resume() } else { done.resume(throwing: error ?? LAError(.authenticationFailed)) }
                }
            }
        } catch let error as LAError {
            switch error.code {
            case .userCancel, .systemCancel, .appCancel, .userFallback: throw Passkey.Cancelled()
            case .passcodeNotSet: throw APIError(message: "Turn on a device passcode in iPhone Settings to use Face ID sign-in.")
            default: throw APIError(message: "Face ID did not work. Try again, or choose another sign-in method.")
            }
        }
        return context
    }

    private static func reply(_ id: String, _ response: [String: Any]) -> [String: Any] {
        ["id": id, "rawId": id, "type": "public-key", "authenticatorAttachment": "platform", "clientExtensionResults": [String: Any](), "response": response]
    }
}
