package com.gdg.disasterwatch

import android.graphics.Color
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.tooling.preview.Preview
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.gdg.disasterwatch.data.DisasterWatchApiClient
import com.gdg.disasterwatch.data.MockDisasterRepository
import com.gdg.disasterwatch.data.RemoteDisasterRepository
import com.gdg.disasterwatch.ui.DisasterWatchController
import com.gdg.disasterwatch.ui.screens.CitizenFeedScreen
import com.gdg.disasterwatch.ui.screens.DispatchDetailScreen
import com.gdg.disasterwatch.ui.theme.DisasterWatchTheme
import com.gdg.disasterwatch.ui.theme.LocalDisasterWatchColors
import kotlinx.coroutines.launch

class DisasterWatchViewModel : ViewModel() {
    private val repository = RemoteDisasterRepository(
        api = DisasterWatchApiClient(baseUrl = BuildConfig.API_BASE_URL),
    )

    val controller = DisasterWatchController(
        disasterRepository = repository,
        subscribeRepository = repository,
        scope = viewModelScope,
    )
}

class MainActivity : ComponentActivity() {
    private val viewModel: DisasterWatchViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val uiState by viewModel.controller.uiState.collectAsState()
            val darkTheme = uiState.darkThemeOverride ?: isSystemInDarkTheme()

            LaunchedEffect(darkTheme) {
                enableEdgeToEdge(
                    statusBarStyle = if (darkTheme) {
                        SystemBarStyle.dark(Color.TRANSPARENT)
                    } else {
                        SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                    },
                    navigationBarStyle = if (darkTheme) {
                        SystemBarStyle.dark(Color.TRANSPARENT)
                    } else {
                        SystemBarStyle.light(Color.TRANSPARENT, Color.TRANSPARENT)
                    },
                )
            }

            DisasterWatchApp(
                controller = viewModel.controller,
                darkTheme = darkTheme,
            )
        }
    }

    override fun onResume() {
        super.onResume()
        // A dispatch can break while the app sits in the background; refresh on the way
        // back only when the feed has actually gone stale.
        viewModel.controller.refreshIfStale()
    }
}

@Composable
fun DisasterWatchApp(
    controller: DisasterWatchController,
    darkTheme: Boolean,
) {
    val uiState by controller.uiState.collectAsState()
    val snackbarHostState = remember { SnackbarHostState() }
    val uriHandler = LocalUriHandler.current
    val scope = rememberCoroutineScope()
    // Hoisted above the feed/detail crossfade so returning from a dispatch restores
    // the reader's place in the list instead of jumping back to the top.
    val feedListState = rememberLazyListState()

    val showMessage: (String) -> Unit = { message ->
        scope.launch {
            snackbarHostState.showSnackbar(message)
        }
    }

    val openUrl: (String) -> Unit = { url ->
        try {
            uriHandler.openUri(url)
        } catch (_: Exception) {
            showMessage("Could not open link: $url")
        }
    }

    DisasterWatchTheme(darkTheme = darkTheme) {
        val colors = LocalDisasterWatchColors.current
        Scaffold(
            containerColor = colors.paper,
            snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
        ) { innerPadding ->
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(bottom = innerPadding.calculateBottomPadding()),
            ) {
                Crossfade(
                    targetState = uiState.selectedDisaster,
                    animationSpec = tween(durationMillis = 180),
                    label = "citizen-route",
                ) { selected ->
                    if (selected != null) {
                        DispatchDetailScreen(
                            disaster = selected,
                            onBack = controller::closeDetail,
                            onOpenUrl = openUrl,
                            onError = showMessage,
                        )
                    } else {
                        CitizenFeedScreen(
                            uiState = uiState,
                            darkTheme = darkTheme,
                            onToggleTheme = { controller.toggleTheme(darkTheme) },
                            onSelectCountry = controller::selectCountry,
                            onOpenDetail = controller::openDetail,
                            onOpenUrl = openUrl,
                            onRefresh = controller::refresh,
                            onEmailChange = controller::updateEmail,
                            onSubscribeSubmit = controller::submitSubscription,
                            listState = feedListState,
                        )
                    }
                }
            }
        }
    }
}

@Preview(showBackground = true)
@Composable
private fun CitizenFeedPreview() {
    val scope = rememberCoroutineScope()
    val mockRepo = remember { MockDisasterRepository() }
    val controller = remember {
        DisasterWatchController(
            disasterRepository = mockRepo,
            subscribeRepository = mockRepo,
            scope = scope,
            initialRefresh = false,
        )
    }
    DisasterWatchApp(controller = controller, darkTheme = false)
}
