package com.gdg.disasterwatch

import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performImeAction
import androidx.compose.ui.test.performTextInput
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.gdg.disasterwatch.data.MockDisasterRepository
import com.gdg.disasterwatch.ui.DisasterWatchController
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * End-to-end checks of the citizen flow against the bundled sample feed, so the
 * screens are exercised on a device without a backend running.
 */
@RunWith(AndroidJUnit4::class)
class CitizenFeedUiTest {
    @get:Rule
    val compose = createComposeRule()

    private fun launchApp() {
        compose.setContent {
            val scope = rememberCoroutineScope()
            val repository = remember { MockDisasterRepository() }
            val controller = remember {
                DisasterWatchController(
                    disasterRepository = repository,
                    subscribeRepository = repository,
                    scope = scope,
                    initialRefresh = false,
                )
            }
            DisasterWatchApp(controller = controller, darkTheme = false)
        }
    }

    @Test
    fun worstDispatchLeadsTheFeed() {
        launchApp()

        compose.onNodeWithText("Landslide buries village in Sichuan").assertIsDisplayed()
        compose.onNodeWithText("Critical").assertIsDisplayed()
    }

    @Test
    fun countryChipFiltersTheFeed() {
        launchApp()

        compose.onNodeWithText("Nepal").performClick()

        compose.onNodeWithText("Magnitude 6.8 earthquake in Sindhupalchok").assertIsDisplayed()
        compose.onNodeWithText("Brahmaputra floods displace thousands in Assam").assertDoesNotExist()
    }

    @Test
    fun dispatchOpensDetailAndBackReturnsToFeed() {
        launchApp()

        compose.onNodeWithText("Landslide buries village in Sichuan").performClick()

        compose.onNodeWithText("Back to feed").assertIsDisplayed()
        compose.onNodeWithText("Verification & sources").assertIsDisplayed()

        compose.onNodeWithText("Back to feed").performClick()

        compose.onNodeWithText("Landslide buries village in Sichuan").assertIsDisplayed()
    }

    @Test
    fun alertsShortcutRevealsTheFormAndRejectsBadAddresses() {
        launchApp()

        compose.onNodeWithText("Alerts").performClick()
        compose.onNode(hasSetTextAction()).performTextInput("not-an-email")
        // The keyboard covers the submit button, so the IME "send" action is the
        // path a reader actually takes here.
        compose.onNode(hasSetTextAction()).performImeAction()

        compose.onNodeWithText("Enter a valid email address.").assertExists()
    }
}
