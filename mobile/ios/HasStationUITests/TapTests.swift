import XCTest

/// Real taps on the demo pages (made-up data, no account), for what a still picture cannot show.
final class TapTests: XCTestCase {
    override func setUp() { continueAfterFailure = false }

    private func open(_ demo: String) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["-demo", demo]
        app.launch()
        return app
    }

    func testDayInModifyFlightsOpens() {
        let app = open("modify")
        let day = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Day 16,'")).firstMatch
        XCTAssertTrue(day.waitForExistence(timeout: 120))
        day.tap()
        XCTAssertTrue(app.buttons["Add flight"].waitForExistence(timeout: 60), "Tapping a day opens its flights")
    }

    func testJetBridgeAnswersNeedNoScrolling() { checkAnswers("question") }
    func testAnswersUnderAnUprightPhotoNeedNoScrolling() { checkAnswers("shoe") }

    private func checkAnswers(_ demo: String) {
        let app = open(demo)
        let yes = app.buttons["YES"], tabs = app.buttons["Home"]
        XCTAssertTrue(yes.waitForExistence(timeout: 120))
        XCTAssertTrue(app.buttons["NO"].exists)
        XCTAssertTrue(tabs.waitForExistence(timeout: 30))
        XCTAssertLessThanOrEqual(yes.frame.maxY, tabs.frame.minY, "YES and NO end above the tab bar")
    }
}
