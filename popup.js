// popup.js
document.addEventListener('DOMContentLoaded', function() {
    // 对社交链接添加悬停效果
    const socialLinks = document.querySelectorAll('.social-link');
    socialLinks.forEach(link => {
        link.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-2px)';
        });
        link.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0)';
        });
    });

    // 获取 DOM 元素
    const importTextarea = document.getElementById('import-textarea');
    const importBtn = document.getElementById('import-btn');
    const credentialsList = document.getElementById('credentials-list');
    const statusMsg = document.getElementById('status-msg');
    const showPageUIToggle = document.getElementById('show-page-ui');
    const darkModeToggle = document.getElementById('dark-mode');
    const uiColorPicker = document.getElementById('ui-color');

    // 从 storage 加载设置
    chrome.storage.local.get(['showPageUI', 'darkMode', 'uiColor'], function(result) {
        // 设置页面 UI 显示开关的状态
        if (result.showPageUI !== undefined) {
            showPageUIToggle.checked = result.showPageUI;
        }

        // 设置深色模式开关的状态
        if (result.darkMode !== undefined) {
            darkModeToggle.checked = result.darkMode;
        }

        // 设置 UI 颜色选择器的值
        if (result.uiColor) {
            uiColorPicker.value = result.uiColor;
        }
    });

    // 获取所有凭证并显示
    refreshCredentialsList();

    // 导入按钮点击事件
    importBtn.addEventListener('click', function() {
        try {
            // 尝试解析 JSON
            let credentialData;
            try {
                credentialData = JSON.parse(importTextarea.value.trim());
            } catch (e) {
                showStatus('导入失败: JSON解析错误 - ' + e.message, false);
                return;
            }

            // 检查必要字段
            if (!credentialData.credentialId) {
                showStatus('导入失败: 缺少必要的凭证ID字段', false);
                return;
            }

            if (!credentialData.privateKey) {
                showStatus('导入失败: 缺少必要的私钥字段', false);
                return;
            }

            // 检查并获取rpId
            let rpId = credentialData.rp_id || credentialData.rpId;
            if (!rpId) {
                // 如果没有提供rpId，使用弹窗获取
                rpId = prompt('请输入此凭证的网站域名 (例如: example.com)');
                if (!rpId) {
                    showStatus('导入取消: 缺少必要的网站域名信息', false);
                    return;
                }
                // 清理域名格式
                rpId = rpId.trim().toLowerCase();
                // 移除http://或https://前缀
                rpId = rpId.replace(/^https?:\/\//, '');
                // 移除尾部的路径
                rpId = rpId.split('/')[0];

                // 更新凭证数据
                credentialData.rp_id = rpId;
            }

            // 保存凭证
            importCredential(credentialData);
        } catch (e) {
            showStatus('导入失败: ' + e.message, false);
        }
    });

    // 页面 UI 显示开关变化事件
    showPageUIToggle.addEventListener('change', function() {
        chrome.storage.local.set({ showPageUI: this.checked });

        // 向所有活跃标签页发送更新消息
        sendMessageToAllTabs({ action: 'updatePageUI', showPageUI: this.checked });
    });

    // 深色模式开关变化事件
    darkModeToggle.addEventListener('change', function() {
        chrome.storage.local.set({ darkMode: this.checked });

        // 向所有活跃标签页发送更新消息
        sendMessageToAllTabs({ action: 'updateDarkMode', darkMode: this.checked });
    });

    // UI 颜色选择器变化事件
    uiColorPicker.addEventListener('change', function() {
        chrome.storage.local.set({ uiColor: this.value });

        // 向所有活跃标签页发送更新消息
        sendMessageToAllTabs({ action: 'updateUIColor', uiColor: this.value });
    });

    // 导入凭证
    function importCredential(credentialData) {
        // 获取当前存储的凭证
        chrome.storage.local.get('webauthn_credentials', function(result) {
            let credentials = result.webauthn_credentials || {};

            // 获取 rpId
            const rpId = credentialData.rp_id || credentialData.rpId;

            // 规范化凭证数据
            const normalizedCredential = {
                credentialId: credentialData.credentialId,
                privateKey: credentialData.privateKey,
                publicKey: credentialData.publicKey || '',
                username: credentialData.username || '',
                rp_id: rpId
            };

            // 添加或更新凭证
            credentials[rpId] = normalizedCredential;

            // 保存到存储
            chrome.storage.local.set({ webauthn_credentials: credentials }, function() {
                importTextarea.value = '';
                refreshCredentialsList();
                showStatus(`成功导入 ${rpId} 的凭证`, true);

                // 向所有活跃标签页发送更新消息
                sendMessageToAllTabs({ action: 'credentialsUpdated', credentials: credentials });
            });
        });
    }

    // 删除凭证
    function deleteCredential(rpId) {
        chrome.storage.local.get('webauthn_credentials', function(result) {
            let credentials = result.webauthn_credentials || {};

            // 检查凭证是否存在
            if (!credentials[rpId]) {
                showStatus(`找不到 ${rpId} 的凭证`, false);
                return;
            }

            // 删除凭证
            delete credentials[rpId];

            // 保存到存储
            chrome.storage.local.set({ webauthn_credentials: credentials }, function() {
                refreshCredentialsList();
                showStatus(`成功删除 ${rpId} 的凭证`, true);

                // 向所有活跃标签页发送更新消息
                sendMessageToAllTabs({ action: 'credentialsUpdated', credentials: credentials });
            });
        });
    }

    // 刷新凭证列表
    function refreshCredentialsList() {
        chrome.storage.local.get('webauthn_credentials', function(result) {
            const credentials = result.webauthn_credentials || {};

            // 清空列表
            credentialsList.innerHTML = '';

            if (Object.keys(credentials).length === 0) {
                const emptyMsg = document.createElement('div');
                emptyMsg.textContent = '没有保存的凭证';
                emptyMsg.className = 'empty-msg';
                credentialsList.appendChild(emptyMsg);
                return;
            }

            // 添加每个凭证到列表
            for (const rpId in credentials) {
                const credential = credentials[rpId];

                const item = document.createElement('div');
                item.className = 'credential-item';

                const info = document.createElement('div');
                info.className = 'credential-info';
                info.textContent = `${rpId} (${credential.username || '无用户名'})`;
                item.appendChild(info);

                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = '删除';
                deleteBtn.className = 'delete-btn';
                deleteBtn.addEventListener('click', function() {
                    if (confirm(`确定要删除 ${rpId} 的凭证吗？`)) {
                        deleteCredential(rpId);
                    }
                });
                item.appendChild(deleteBtn);

                credentialsList.appendChild(item);
            }
        });
    }

    // 显示状态消息
    function showStatus(message, isSuccess) {
        statusMsg.textContent = message;
        statusMsg.className = 'status-msg ' + (isSuccess ? 'success' : 'error');
        statusMsg.style.display = 'block';

        // 5秒后隐藏消息
        setTimeout(() => {
            statusMsg.style.display = 'none';
        }, 5000);
    }

    // 向所有活跃标签页发送消息
    function sendMessageToAllTabs(message) {
        chrome.tabs.query({}, function(tabs) {
            for (let tab of tabs) {
                chrome.tabs.sendMessage(tab.id, message).catch(() => {
                    // 忽略可能的错误（例如无法连接到内容脚本的标签）
                });
            }
        });
    }
});