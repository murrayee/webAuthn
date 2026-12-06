// background.js
// 首次安装或更新时设置默认值
chrome.runtime.onInstalled.addListener(function(details) {
    if (details.reason === 'install' || details.reason === 'update') {
        // 设置默认UI选项
        chrome.storage.local.get(['showPageUI', 'darkMode', 'uiColor'], function(result) {
            const defaults = {};

            if (result.showPageUI === undefined) {
                defaults.showPageUI = true;
            }

            if (result.darkMode === undefined) {
                defaults.darkMode = true;
            }

            if (!result.uiColor) {
                defaults.uiColor = '#008000';
            }

            if (Object.keys(defaults).length > 0) {
                chrome.storage.local.set(defaults);
            }
        });

        // 将凭证从localStorage迁移到chrome.storage（如果需要）
        chrome.tabs.query({active: true, currentWindow: true}, function(tabs) {
            if (tabs.length > 0) {
                // 使用 chrome.scripting.executeScript 替代 chrome.tabs.executeScript
                chrome.scripting.executeScript({
                    target: {tabId: tabs[0].id},
                    func: function() {
                        const credentials = localStorage.getItem('webauthn_credentials');
                        return credentials ? JSON.parse(credentials) : null;
                    }
                }).then(function(results) {
                    if (results && results[0] && results[0].result) {
                        chrome.storage.local.get('webauthn_credentials', function(data) {
                            if (!data.webauthn_credentials) {
                                chrome.storage.local.set({ webauthn_credentials: results[0].result });
                            }
                        });
                    }
                }).catch(function(error) {
                    console.error('Error executing content script:', error);
                });
            }
        });
    }
});

// 处理来自内容脚本的消息
chrome.runtime.onMessage.addListener(function(message, sender, sendResponse) {
    if (message.action === 'getCredentials') {
        chrome.storage.local.get('webauthn_credentials', function(result) {
            sendResponse({ credentials: result.webauthn_credentials || {} });
        });
        return true;  // 异步响应
    }

    if (message.action === 'getUISettings') {
        chrome.storage.local.get(['showPageUI', 'darkMode', 'uiColor'], function(result) {
            sendResponse({
                showPageUI: result.showPageUI !== undefined ? result.showPageUI : true,
                darkMode: result.darkMode !== undefined ? result.darkMode : true,
                uiColor: result.uiColor || '#008000'
            });
        });
        return true;  // 异步响应
    }
});