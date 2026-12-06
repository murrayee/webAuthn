// content-script.js
console.log('[WebAuthn钩子] 内容脚本已启动');

// 存储UI设置
let uiSettings = {
    showPageUI: true,
    darkMode: true,
    uiColor: '#008000'
};

// 从扩展获取UI设置
chrome.runtime.sendMessage({ action: 'getUISettings' }, function(response) {
    if (response) {
        uiSettings = response;
        updateUIWithSettings();
    }
});

// 监听来自popup或background的消息
chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
    if (message.action === 'updatePageUI') {
        uiSettings.showPageUI = message.showPageUI;
        updateUIWithSettings();
    } else if (message.action === 'updateDarkMode') {
        uiSettings.darkMode = message.darkMode;
        updateUIWithSettings();
    } else if (message.action === 'updateUIColor') {
        uiSettings.uiColor = message.uiColor;
        updateUIWithSettings();
    } else if (message.action === 'credentialsUpdated') {
        // 通知页面脚本凭证已更新
        window.postMessage({ action: 'updateCredentials', credentials: message.credentials }, '*');
    }
});

// 根据设置更新UI
function updateUIWithSettings() {
    const floatButton = document.getElementById('webauthn-hook-float-button');
    const controlPanel = document.getElementById('webauthn-hook-control');

    if (floatButton) {
        floatButton.style.display = uiSettings.showPageUI ? 'block' : 'none';
        floatButton.style.backgroundColor = uiSettings.uiColor;
    }

    if (controlPanel) {
        if (uiSettings.darkMode) {
            controlPanel.classList.add('dark-mode');
        } else {
            controlPanel.classList.remove('dark-mode');
        }
    }
}

// 注入外部脚本方法（避免内联脚本限制）
function injectExternalScript() {
    try {
        const script = document.createElement('script');
        script.src = chrome.runtime.getURL('hook-script.js');
        script.onload = function() {
            console.log('[WebAuthn钩子] 外部脚本已加载');
            // 脚本加载后移除，但代码已执行
            this.remove();
        };
        // 尽早添加脚本
        (document.head || document.documentElement).appendChild(script);
        console.log('[WebAuthn钩子] 外部脚本已注入');
    } catch (e) {
        console.error('[WebAuthn钩子] 注入脚本错误:', e);
    }
}

// 在文档开始时尝试注入
injectExternalScript();

// 如果DOM已加载，再次尝试
if (document.readyState !== 'loading') {
    console.log('[WebAuthn钩子] 文档已加载，再次尝试注入');
    injectExternalScript();
} else {
    document.addEventListener('DOMContentLoaded', function() {
        console.log('[WebAuthn钩子] DOM已加载，再次尝试注入');
        injectExternalScript();
    });
}

// 获取凭证并传递给注入脚本
function sendCredentialsToPage() {
    chrome.runtime.sendMessage({ action: 'getCredentials' }, function(response) {
        if (response && response.credentials) {
            window.postMessage({
                action: 'setCredentials',
                credentials: response.credentials
            }, '*');
        }
    });
}

// 在DOM加载后发送凭证
if (document.readyState === 'complete') {
    sendCredentialsToPage();
} else {
    window.addEventListener('load', sendCredentialsToPage);
}

// 监听页面中的凭证操作请求
window.addEventListener('message', function(event) {
    // 确保消息来源是同一窗口
    if (event.source === window) {
        const { action, data } = event.data || {};

        if (action === 'saveCredential') {
            // 从页面保存凭证到扩展存储
            chrome.runtime.sendMessage({
                action: 'getCredentials'
            }, function(response) {
                const credentials = response.credentials || {};
                const rpId = data.rp_id || data.rpId;

                credentials[rpId] = data;

                chrome.storage.local.set({
                    webauthn_credentials: credentials
                }, function() {
                    window.postMessage({
                        action: 'saveCredentialResult',
                        success: true,
                        message: `成功保存 ${rpId} 的凭证`
                    }, '*');
                });
            });
        }
    }
});