import AuthenticationServices
import UIKit

extension Data {
    init?(base64URL text: String) {
        var value = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while value.count % 4 != 0 { value += "=" }
        self.init(base64Encoded: value)
    }
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}

/// Runs one Face ID / passkey prompt with the options the server sent, and returns the reply it expects.
@MainActor
final class Passkey: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    struct Cancelled: Error {}

    private static var running: Passkey?
    private var continuation: CheckedContinuation<ASAuthorization, Error>?

    static func signIn(_ options: [String: Any]) async throws -> [String: Any] {
        let request = provider(options).createCredentialAssertionRequest(challenge: try challenge(options))
        request.userVerificationPreference = .required
        request.allowedCredentials = ((options["allowCredentials"] as? [[String: Any]]) ?? [])
            .compactMap { ($0["id"] as? String).flatMap { Data(base64URL: $0) } }
            .map { ASAuthorizationPlatformPublicKeyCredentialDescriptor(credentialID: $0) }
        guard let result = try await run(request).credential as? ASAuthorizationPlatformPublicKeyCredentialAssertion else { throw Cancelled() }
        return reply(result.credentialID, [
            "clientDataJSON": result.rawClientDataJSON.base64URL,
            "authenticatorData": result.rawAuthenticatorData.base64URL,
            "signature": result.signature.base64URL,
            "userHandle": result.userID.base64URL,
        ])
    }

    static func create(_ options: [String: Any]) async throws -> [String: Any] {
        let user = options["user"] as? [String: Any] ?? [:]
        guard let id = (user["id"] as? String).flatMap({ Data(base64URL: $0) }) else { throw APIError(message: "Unable to create a passkey. Please try again.") }
        let request = provider(options).createCredentialRegistrationRequest(challenge: try challenge(options), name: user["name"] as? String ?? "HAS-Station", userID: id)
        request.userVerificationPreference = .required
        guard let result = try await run(request).credential as? ASAuthorizationPlatformPublicKeyCredentialRegistration,
              let attestation = result.rawAttestationObject else { throw Cancelled() }
        return reply(result.credentialID, [
            "clientDataJSON": result.rawClientDataJSON.base64URL,
            "attestationObject": attestation.base64URL,
            "transports": ["internal", "hybrid"],
        ])
    }

    private static func provider(_ options: [String: Any]) -> ASAuthorizationPlatformPublicKeyCredentialProvider {
        ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: options["rpId"] as? String ?? "has-station.com")
    }

    private static func challenge(_ options: [String: Any]) throws -> Data {
        guard let data = (options["challenge"] as? String).flatMap({ Data(base64URL: $0) }) else { throw APIError(message: "Unable to start the passkey. Please try again.") }
        return data
    }

    private static func reply(_ id: Data, _ response: [String: Any]) -> [String: Any] {
        ["id": id.base64URL, "rawId": id.base64URL, "type": "public-key", "authenticatorAttachment": "platform", "clientExtensionResults": [String: Any](), "response": response]
    }

    private static func run(_ request: ASAuthorizationRequest) async throws -> ASAuthorization {
        let prompt = Passkey()
        running = prompt
        defer { running = nil }
        do {
            return try await withCheckedThrowingContinuation { continuation in
                prompt.continuation = continuation
                let controller = ASAuthorizationController(authorizationRequests: [request])
                controller.delegate = prompt
                controller.presentationContextProvider = prompt
                controller.performRequests()
            }
        } catch let error as ASAuthorizationError {
            if error.code == .canceled { throw Cancelled() }
            // Also what iOS reports until has-station.com lists this app.
            throw APIError(message: "Face ID sign-in is not available right now. Use your password and a verification code.", code: "PASSKEY_UNAVAILABLE")
        }
    }

    nonisolated func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        MainActor.assumeIsolated {
            continuation?.resume(returning: authorization)
            continuation = nil
        }
    }
    nonisolated func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        MainActor.assumeIsolated {
            continuation?.resume(throwing: error)
            continuation = nil
        }
    }
    nonisolated func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        MainActor.assumeIsolated {
            UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first ?? ASPresentationAnchor()
        }
    }
}
