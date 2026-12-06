console.log('[WebAuthn钩子] 钩子脚本开始执行');

let credentials = {};

let uiSettings = {
    showPageUI: true,
    darkMode: true,
    uiColor: '#008000'
};

function createControlUI() {
    const existingControl = document.getElementById('webauthn-hook-control');
    if (existingControl) {
        return;
    }

    const control = document.createElement('div');
    control.id = 'webauthn-hook-control';
    control.style.position = 'fixed';
    control.style.bottom = '10px';
    control.style.right = '10px';
    control.style.width = '350px';
    control.style.padding = '15px';
    control.style.borderRadius = '8px';
    control.style.boxShadow = '0 0 15px rgba(0, 0, 0, 0.4)';
    control.style.zIndex = '999999';
    control.style.display = 'none';
    control.style.maxHeight = '80vh';
    control.style.overflowY = 'auto';
    control.style.boxSizing = 'border-box';
    control.style.fontSize = '14px';
    control.style.transition = 'all 0.3s ease';

    control.classList.add('webauthn-hook-ui');
    if (uiSettings.darkMode) {
        control.classList.add('dark-mode');
    }

    const titleBar = document.createElement('div');
    titleBar.style.display = 'flex';
    titleBar.style.justifyContent = 'space-between';
    titleBar.style.alignItems = 'center';
    titleBar.style.marginBottom = '15px';
    titleBar.style.paddingBottom = '10px';
    titleBar.style.borderBottom = '1px solid var(--border-color, #ddd)';
    control.appendChild(titleBar);

    const title = document.createElement('div');
    title.textContent = 'WebAuthn 凭证管理';
    title.style.fontWeight = 'bold';
    title.style.fontSize = '16px';
    titleBar.appendChild(title);

    const closeButton = document.createElement('button');
    closeButton.textContent = '×';
    closeButton.style.background = 'none';
    closeButton.style.border = 'none';
    closeButton.style.fontSize = '20px';
    closeButton.style.cursor = 'pointer';
    closeButton.style.color = 'var(--text-color, #333)';
    closeButton.style.padding = '0 5px';
    closeButton.onclick = function() {
        control.style.display = 'none';
    };
    titleBar.appendChild(closeButton);

    const importSection = document.createElement('div');
    importSection.style.marginBottom = '20px';
    control.appendChild(importSection);

    const importTitle = document.createElement('div');
    importTitle.textContent = '导入凭证';
    importTitle.style.fontWeight = 'bold';
    importTitle.style.marginBottom = '8px';
    importSection.appendChild(importTitle);

    const importTextarea = document.createElement('textarea');
    importTextarea.id = 'webauthn-import-textarea';
    importTextarea.placeholder = '粘贴凭证JSON数据...';
    importTextarea.style.width = '100%';
    importTextarea.style.height = '100px';
    importTextarea.style.padding = '8px';
    importTextarea.style.boxSizing = 'border-box';
    importTextarea.style.marginBottom = '10px';
    importTextarea.style.border = '1px solid var(--border-color, #ddd)';
    importTextarea.style.borderRadius = '4px';
    importTextarea.style.resize = 'vertical';
    importTextarea.style.backgroundColor = 'var(--input-bg-color, white)';
    importTextarea.style.color = 'var(--text-color, #333)';
    importSection.appendChild(importTextarea);

    // 导入按钮
    const importButton = document.createElement('button');
    importButton.textContent = '导入';
    importButton.style.padding = '8px 16px';
    importButton.style.backgroundColor = 'var(--button-color, #3498db)';
    importButton.style.color = 'white';
    importButton.style.border = 'none';
    importButton.style.borderRadius = '4px';
    importButton.style.cursor = 'pointer';
    importButton.onclick = function() {
        try {
            const jsonData = importTextarea.value.trim();
            if (!jsonData) {
                showStatusMessage('请输入凭证数据', false);
                return;
            }

            // 尝试解析JSON
            let credentialData;
            try {
                credentialData = JSON.parse(jsonData);
            } catch (e) {
                showStatusMessage('JSON解析错误: ' + e.message, false);
                return;
            }

            // 导入凭证
            const result = importCredential(credentialData);
            if (result.success) {
                importTextarea.value = '';
                showStatusMessage(result.message, true);
            } else {
                showStatusMessage(result.message, false);
            }
        } catch (e) {
            showStatusMessage('导入失败: ' + e.message, false);
        }
    };
    importSection.appendChild(importButton);

    // 凭证列表区域
    const listSection = document.createElement('div');
    control.appendChild(listSection);

    const listTitle = document.createElement('div');
    listTitle.textContent = '已保存的凭证';
    listTitle.style.fontWeight = 'bold';
    listTitle.style.marginBottom = '8px';
    listSection.appendChild(listTitle);

    const credentialsList = document.createElement('div');
    credentialsList.id = 'credentials-list';
    credentialsList.style.maxHeight = '200px';
    credentialsList.style.overflowY = 'auto';
    credentialsList.style.border = '1px solid var(--border-color, #ddd)';
    credentialsList.style.borderRadius = '4px';
    credentialsList.style.backgroundColor = 'var(--list-bg-color, #f9f9f9)';
    listSection.appendChild(credentialsList);

    // 状态消息区域
    const statusMsg = document.createElement('div');
    statusMsg.id = 'webauthn-status-msg';
    statusMsg.style.marginTop = '15px';
    statusMsg.style.padding = '8px';
    statusMsg.style.borderRadius = '4px';
    statusMsg.style.display = 'none';
    control.appendChild(statusMsg);

    // 页脚区域
    const footer = document.createElement('div');
    footer.style.marginTop = '20px';
    footer.style.paddingTop = '15px';
    footer.style.borderTop = '1px solid var(--border-color, #ddd)';
    footer.style.fontSize = '12px';
    footer.style.textAlign = 'center';
    control.appendChild(footer);

    // 社交链接
    const footerLinks = document.createElement('div');
    footerLinks.style.display = 'flex';
    footerLinks.style.justifyContent = 'center';
    footerLinks.style.gap = '20px';
    footerLinks.style.marginBottom = '5px';
    footer.appendChild(footerLinks);

    // GitHub 链接
    const githubLink = document.createElement('a');
    githubLink.href = 'https://github.com/0xcchen01';
    githubLink.target = '_blank';
    githubLink.style.display = 'flex';
    githubLink.style.alignItems = 'center';
    githubLink.style.color = 'var(--button-color, #3498db)';
    githubLink.style.textDecoration = 'none';
    githubLink.style.transition = 'color 0.2s';
    githubLink.innerHTML = `
    <svg viewBox="0 0 24 24" width="16" height="16" style="margin-right: 4px;">
      <path fill="currentColor" d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
    </svg>
    GitHub
  `;
    footerLinks.appendChild(githubLink);

    // Twitter 链接
    const twitterLink = document.createElement('a');
    twitterLink.href = 'https://x.com/notifications';
    twitterLink.target = '_blank';
    twitterLink.style.display = 'flex';
    twitterLink.style.alignItems = 'center';
    twitterLink.style.color = 'var(--button-color, #3498db)';
    twitterLink.style.textDecoration = 'none';
    twitterLink.style.transition = 'color 0.2s';
    twitterLink.innerHTML = `
    <svg viewBox="0 0 24 24" width="16" height="16" style="margin-right: 4px;">
      <path fill="currentColor" d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
    </svg>
    Twitter
  `;
    footerLinks.appendChild(twitterLink);

    // 开发者信息
    const developerInfo = document.createElement('div');
    developerInfo.style.color = 'var(--text-color, #7f8c8d)';
    developerInfo.style.opacity = '0.7';
    developerInfo.style.fontStyle = 'italic';
    developerInfo.textContent = 'Developed by Chen';
    footer.appendChild(developerInfo);

    // 添加CSS样式
    const style = document.createElement('style');
    style.textContent = `
    .webauthn-hook-ui {
      --text-color: #333;
      --bg-color: #f5f5f5;
      --border-color: #ddd;
      --button-color: #3498db;
      --button-hover-color: #2980b9;
      --input-bg-color: white;
      --list-bg-color: #f9f9f9;
      --item-hover-color: #f0f0f0;
      --delete-button-color: #e74c3c;
      --success-bg: #dff0d8;
      --success-color: #3c763d;
      --error-bg: #f2dede;
      --error-color: #a94442;
      background-color: var(--bg-color);
      color: var(--text-color);
    }
    
    .webauthn-hook-ui.dark-mode {
      --text-color: #f0f0f0;
      --bg-color: #2c3e50;
      --border-color: #34495e;
      --button-color: #3498db;
      --button-hover-color: #2980b9;
      --input-bg-color: #34495e;
      --list-bg-color: #34495e;
      --item-hover-color: #3d566e;
      --delete-button-color: #e74c3c;
      --success-bg: #264d26;
      --success-color: #a3d9a3;
      --error-bg: #6b2828;
      --error-color: #f2a3a3;
    }
    
    .credential-item {
      padding: 8px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid var(--border-color);
    }
    
    .credential-item:last-child {
      border-bottom: none;
    }
    
    .credential-item:hover {
      background-color: var(--item-hover-color);
    }
    
    .credential-info {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-grow: 1;
      margin-right: 10px;
    }
    
    .delete-btn {
      background-color: var(--delete-button-color);
      color: white;
      border: none;
      border-radius: 3px;
      padding: 3px 8px;
      cursor: pointer;
      font-size: 12px;
    }
    
    .empty-msg {
      padding: 10px;
      text-align: center;
      color: var(--text-color);
      opacity: 0.7;
      font-style: italic;
    }
    
    .status-success {
      background-color: var(--success-bg);
      color: var(--success-color);
    }
    
    .status-error {
      background-color: var(--error-bg);
      color: var(--error-color);
    }
    
    /* Footer styles */
    .footer-link {
      color: var(--button-color);
      text-decoration: none;
      transition: color 0.2s;
    }
    
    .footer-link:hover {
      color: var(--button-hover-color);
    }
  `;
    document.head.appendChild(style);

    // 创建浮动按钮
    const floatButton = document.createElement('div');
    floatButton.id = 'webauthn-hook-float-button';
    floatButton.textContent = '🔑';
    floatButton.title = 'WebAuthn 凭证管理';
    floatButton.style.position = 'fixed';
    floatButton.style.bottom = '10px';
    floatButton.style.right = '10px';
    floatButton.style.width = '36px';
    floatButton.style.height = '36px';
    floatButton.style.backgroundColor = uiSettings.uiColor;
    floatButton.style.color = 'white';
    floatButton.style.borderRadius = '50%';
    floatButton.style.textAlign = 'center';
    floatButton.style.lineHeight = '36px';
    floatButton.style.fontSize = '18px';
    floatButton.style.cursor = 'pointer';
    floatButton.style.zIndex = '999998';
    floatButton.style.boxShadow = '0 2px 10px rgba(0, 0, 0, 0.2)';
    floatButton.style.transition = 'transform 0.2s ease, background-color 0.3s ease';
    floatButton.style.display = uiSettings.showPageUI ? 'block' : 'none';

    // 悬停效果
    floatButton.onmouseover = function() {
        this.style.transform = 'scale(1.1)';
    };
    floatButton.onmouseout = function() {
        this.style.transform = 'scale(1)';
    };

    // 点击打开控制面板
    floatButton.onclick = function() {
        refreshCredentialsList();
        control.style.display = 'block';
    };

    // 添加到页面
    document.body.appendChild(control);
    document.body.appendChild(floatButton);

    return {
        control,
        floatButton,
        refreshCredentialsList: refreshCredentialsList,
        showStatusMessage: showStatusMessage
    };
}

// 刷新凭证列表 - 确保这个函数在使用前已定义
function refreshCredentialsList() {
    const list = document.getElementById('credentials-list');
    if (!list) return;

    // 清空列表
    list.innerHTML = '';

    if (Object.keys(credentials).length === 0) {
        const emptyMsg = document.createElement('div');
        emptyMsg.textContent = '没有保存的凭证';
        emptyMsg.className = 'empty-msg';
        list.appendChild(emptyMsg);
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
        deleteBtn.onclick = function(e) {
            e.stopPropagation();
            if (confirm(`确定要删除 ${rpId} 的凭证吗？`)) {
                const result = deleteCredential(rpId);
                showStatusMessage(result.message, result.success);
            }
        };
        item.appendChild(deleteBtn);

        list.appendChild(item);
    }
}

// 显示状态消息 - 确保这个函数在使用前已定义
function showStatusMessage(message, isSuccess) {
    const statusMsg = document.getElementById('webauthn-status-msg');
    if (!statusMsg) return;

    statusMsg.textContent = message;
    statusMsg.className = isSuccess ? 'status-success' : 'status-error';
    statusMsg.style.display = 'block';

    // 5秒后隐藏消息
    setTimeout(() => {
        statusMsg.style.display = 'none';
    }, 5000);
}

// 监听来自内容脚本的消息
window.addEventListener('message', function(event) {
    // 确保消息来源是同一窗口
    if (event.source === window) {
        const { action, credentials: newCredentials, success, message } = event.data || {};

        if (action === 'setCredentials' && newCredentials) {
            credentials = newCredentials;
            console.log('[WebAuthn钩子] 已从扩展接收凭证数据');

            // 如果已存在UI，刷新凭证列表
            refreshCredentialsList();

            // 显示激活指示器
            showActivationIndicator();
        } else if (action === 'updateCredentials' && newCredentials) {
            credentials = newCredentials;
            console.log('[WebAuthn钩子] 凭证数据已更新');

            // 刷新凭证列表
            refreshCredentialsList();
        } else if (action === 'saveCredentialResult') {
            // 显示保存结果
            if (success) {
                showStatusMessage(message, true);
            } else {
                showStatusMessage(message, false);
            }
        }
    }
});

// Base64URL 编码/解码工具函数
class Base64URL {
    static encode(data) {
        if (data instanceof ArrayBuffer || data instanceof Uint8Array) {
            data = new Uint8Array(data);
            let binary = '';
            for (let i = 0; i < data.byteLength; i++) {
                binary += String.fromCharCode(data[i]);
            }
            return btoa(binary)
                .replace(/\+/g, '-')
                .replace(/\//g, '_')
                .replace(/=/g, '');
        } else if (typeof data === 'string') {
            return btoa(data)
                .replace(/\+/g, '-')
                .replace(/\//g, '_')
                .replace(/=/g, '');
        }
        throw new Error('不支持的 Base64URL 编码数据类型');
    }

    static decode(data) {
        const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
        const padding = '='.repeat((4 - (base64.length % 4)) % 4);
        const binary = atob(base64 + padding);
        const buffer = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            buffer[i] = binary.charCodeAt(i);
        }
        return buffer.buffer;
    }
}

// 标准 base64 解码
function base64Decode(base64) {
    const binary = atob(base64);
    const buffer = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        buffer[i] = binary.charCodeAt(i);
    }
    return buffer.buffer;
}

// 创建 authenticatorData
async function createAuthenticatorData(rpId, flags = 0x1D) {
    console.log('[WebAuthn钩子] 创建 authenticatorData, rpId:', rpId);
    const rpIdHash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(rpId));
    const counterBytes = new Uint8Array([0, 0, 0, 0]);  // 计数器设为0

    const authenticatorData = new Uint8Array(rpIdHash.byteLength + 1 + counterBytes.byteLength);
    authenticatorData.set(new Uint8Array(rpIdHash), 0);
    authenticatorData.set(new Uint8Array([flags]), rpIdHash.byteLength);  // 设置标志位
    authenticatorData.set(counterBytes, rpIdHash.byteLength + 1);

    return authenticatorData.buffer;
}

// 创建 clientDataJSON
function createClientDataJSON(challenge, origin) {
    const clientData = {
        type: 'webauthn.get',
        challenge: challenge,
        origin: origin,
        crossOrigin: false
    };

    return JSON.stringify(clientData);
}

// 将ECDSA签名格式化为DER格式
function formatSignatureToDER(signatureRaw) {
    // 分离r和s值 (每个32字节)
    let r = signatureRaw.slice(0, 32);
    let s = signatureRaw.slice(32, 64);

    // 移除前导零
    function removeLeadingZeros(buffer) {
        let i = 0;
        while (i < buffer.length && buffer[i] === 0) {
            i++;
        }
        return i > 0 ? buffer.slice(i) : buffer;
    }

    r = removeLeadingZeros(r);
    s = removeLeadingZeros(s);

    // 如果最高位为1，添加一个前导0
    if (r[0] & 0x80) {
        const padded = new Uint8Array(r.length + 1);
        padded[0] = 0;
        padded.set(r, 1);
        r = padded;
    }

    if (s[0] & 0x80) {
        const padded = new Uint8Array(s.length + 1);
        padded[0] = 0;
        padded.set(s, 1);
        s = padded;
    }

    // 创建DER编码
    const rLength = r.length;
    const sLength = s.length;

    const rEncoded = new Uint8Array(2 + rLength);
    rEncoded[0] = 0x02; // INTEGER类型
    rEncoded[1] = rLength; // 长度
    rEncoded.set(r, 2);

    const sEncoded = new Uint8Array(2 + sLength);
    sEncoded[0] = 0x02; // INTEGER类型
    sEncoded[1] = sLength; // 长度
    sEncoded.set(s, 2);

    // 合并为SEQUENCE
    const sequenceContent = new Uint8Array(rEncoded.length + sEncoded.length);
    sequenceContent.set(rEncoded, 0);
    sequenceContent.set(sEncoded, rEncoded.length);

    const sequence = new Uint8Array(2 + sequenceContent.length);
    sequence[0] = 0x30; // SEQUENCE类型
    sequence[1] = sequenceContent.length; // 长度
    sequence.set(sequenceContent, 2);

    return sequence.buffer;
}

// 保存原始方法
const originalCredentialsGet = navigator.credentials.get;

// 导入凭证函数
function importCredential(credentialData) {
    try {
        // 验证必要字段
        if (!credentialData.credentialId) {
            throw new Error('缺少必要的凭证ID字段');
        }

        if (!credentialData.privateKey) {
            throw new Error('缺少必要的私钥字段');
        }

        // 检查rpId字段（可能是rp_id或rpId）
        let rpId = credentialData.rp_id || credentialData.rpId;
        if (!rpId) {
            throw new Error('缺少必要的rpId字段');
        }

        // 规范化凭证数据
        const normalizedCredential = {
            credentialId: credentialData.credentialId,
            privateKey: credentialData.privateKey,
            publicKey: credentialData.publicKey || '', // 公钥可选
            username: credentialData.username || '', // 用户名可选
            rp_id: rpId
        };

        // 保存凭证到扩展存储
        window.postMessage({
            action: 'saveCredential',
            data: normalizedCredential
        }, '*');

        return {
            success: true,
            message: `正在保存 ${rpId} 的凭证...`
        };
    } catch (error) {
        console.error('[WebAuthn钩子] 导入凭证错误:', error);
        return {
            success: false,
            message: '导入凭证失败: ' + error.message
        };
    }
}

// 删除凭证函数
function deleteCredential(rpId) {
    // 通知内容脚本删除凭证
    window.postMessage({
        action: 'deleteCredential',
        data: rpId
    }, '*');

    return {
        success: true,
        message: `正在删除 ${rpId} 的凭证...`
    };
}

// 创建一个自定义事件监听器，用于与插件的弹出窗口或选项页面通信
window.addEventListener('message', function(event) {
    // 确保消息来源是安全的
    if (event.source === window) {
        const { action, data } = event.data || {};

        // 根据不同的操作执行不同的操作
        if (action === 'importCredential') {
            const result = importCredential(data);
            window.postMessage({ action: 'importCredentialResult', result }, '*');
        } else if (action === 'deleteCredential') {
            const result = deleteCredential(data);
            window.postMessage({ action: 'deleteCredentialResult', result }, '*');
        } else if (action === 'getAllCredentials') {
            window.postMessage({ action: 'getAllCredentialsResult', credentials: credentials }, '*');
        }
    }
});

// 钩子函数
navigator.credentials.get = function (options) {
    // 检查是否是要求publicKey类型的凭据
    if (options && options.publicKey) {
        console.log('[WebAuthn钩子] WebAuthn 请求被拦截:', options);

        // 获取挑战
        const originalChallenge = options.publicKey.challenge;

        // 确定 RP ID
        const requestRpId = options.publicKey.rpId || window.location.hostname;
        console.log('[WebAuthn钩子] 请求的 rpId:', requestRpId);

        // 检查是否有匹配的凭证
        let matchedCredential = null;
        let matchedDomain = null;

        for (const domain in credentials) {
            const credential = credentials[domain];

            // 提取rpId
            const rpId = credential.rp_id || credential.rpId || domain;

            // 检查域名或rpId是否匹配
            if (requestRpId === rpId || requestRpId.endsWith('.' + rpId) ||
                window.location.hostname === rpId || window.location.hostname.endsWith('.' + rpId)) {
                matchedCredential = credential;
                matchedDomain = domain;
                console.log('[WebAuthn钩子] 找到匹配凭证:', domain);
                break;
            }
        }

        if (matchedCredential) {
            console.log('[WebAuthn钩子] 使用凭证:', matchedDomain);

            return new Promise(async (resolve) => {
                try {
                    // 1. 获取base64URL编码的challenge
                    const challengeBase64 = Base64URL.encode(originalChallenge);

                    // 2. 准备origin
                    const origin = window.location.origin;

                    // 3. 确定使用的rpId
                    const useRpId = matchedCredential.rp_id || matchedCredential.rpId || requestRpId;

                    // 4. 生成authenticatorData
                    const authenticatorData = await createAuthenticatorData(useRpId);

                    // 5. 生成clientDataJSON
                    const clientDataJSON = createClientDataJSON(challengeBase64, origin);
                    const clientDataJSONBuffer = new TextEncoder().encode(clientDataJSON).buffer;

                    // 6. 计算clientDataHash
                    const clientDataHash = await crypto.subtle.digest('SHA-256', clientDataJSONBuffer);

                    // 7. 创建签名基础数据 (authenticatorData + clientDataHash)
                    const signatureBase = new Uint8Array(authenticatorData.byteLength + clientDataHash.byteLength);
                    signatureBase.set(new Uint8Array(authenticatorData), 0);
                    signatureBase.set(new Uint8Array(clientDataHash), authenticatorData.byteLength);

                    // 8. 解码私钥
                    let privateKeyBuffer;
                    try {
                        // 尝试多种解码方式
                        if (matchedCredential.privateKey.includes('-') || matchedCredential.privateKey.includes('_')) {
                            // Base64URL编码的私钥
                            privateKeyBuffer = Base64URL.decode(matchedCredential.privateKey);
                        } else {
                            // 标准Base64编码的私钥
                            privateKeyBuffer = base64Decode(matchedCredential.privateKey);
                        }
                    } catch (e) {
                        console.error('[WebAuthn钩子] 私钥解码失败:', e);
                        return originalCredentialsGet.apply(navigator.credentials, [options]);
                    }

                    // 9. 导入私钥
                    const privateKey = await crypto.subtle.importKey(
                        'pkcs8',
                        privateKeyBuffer,
                        {
                            name: 'ECDSA',
                            namedCurve: 'P-256'
                        },
                        false,
                        ['sign']
                    );

                    // 10. 生成签名
                    const signatureRaw = await crypto.subtle.sign(
                        {
                            name: 'ECDSA',
                            hash: {name: 'SHA-256'},
                        },
                        privateKey,
                        signatureBase
                    );

                    // 11. 处理签名为DER格式
                    const signatureDER = formatSignatureToDER(new Uint8Array(signatureRaw));

                    // 12. 解码凭证ID
                    const credentialIdBuffer = Base64URL.decode(matchedCredential.credentialId);

                    // 13. 构造WebAuthn响应对象
                    const credential = {
                        id: matchedCredential.credentialId,
                        type: 'public-key',
                        rawId: credentialIdBuffer,
                        response: {
                            authenticatorData: authenticatorData,
                            clientDataJSON: clientDataJSONBuffer,
                            signature: signatureDER,
                            userHandle: new TextEncoder().encode(matchedCredential.username || '').buffer
                        },
                        authenticatorAttachment: "platform",
                        getClientExtensionResults: function () {
                            return {};
                        }
                    };

                    console.log('[WebAuthn钩子] WebAuthn 凭证对象创建完成');
                    resolve(credential);
                } catch (error) {
                    console.error('[WebAuthn钩子] 生成WebAuthn响应时出错:', error);
                    // 如果出错，使用原始方法
                    return originalCredentialsGet.apply(navigator.credentials, [options]);
                }
            });
        }
    }

    // 不是publicKey类型或没找到匹配的凭证，使用原始方法
    return originalCredentialsGet.apply(navigator.credentials, arguments);
};

// 显示激活指示器
function showActivationIndicator() {
    try {
        // 检查是否有凭证
        const credentialCount = Object.keys(credentials).length;
        if (credentialCount === 0) return;

        const domains = Object.keys(credentials).join(', ');

        // 创建指示器
        const indicator = document.createElement('div');
        indicator.style.position = 'fixed';
        indicator.style.bottom = '50px';
        indicator.style.right = '10px';
        indicator.style.background = uiSettings.uiColor;
        indicator.style.color = 'white';
        indicator.style.padding = '8px 12px';
        indicator.style.borderRadius = '4px';
        indicator.style.zIndex = '999997';
        indicator.style.fontSize = '12px';
        indicator.style.boxShadow = '0 2px 5px rgba(0, 0, 0, 0.2)';
        indicator.style.opacity = '0';
        indicator.style.transform = 'translateY(20px)';
        indicator.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
        indicator.textContent = `WebAuthn 凭证已激活: ${domains}`;

        // 添加到文档
        document.body.appendChild(indicator);

        // 触发过渡动画
        setTimeout(() => {
            indicator.style.opacity = '1';
            indicator.style.transform = 'translateY(0)';
        }, 100);

        // 5秒后淡出
        setTimeout(() => {
            indicator.style.opacity = '0';
            indicator.style.transform = 'translateY(20px)';

            // 动画完成后移除
            setTimeout(() => indicator.remove(), 300);
        }, 5000);
    } catch (e) {
        // 忽略任何错误
        console.error('[WebAuthn钩子] 显示激活指示器错误:', e);
    }
}

// 更新UI设置
function updateUIWithSettings() {
    const floatButton = document.getElementById('webauthn-hook-float-button');
    const control = document.getElementById('webauthn-hook-control');

    if (floatButton) {
        floatButton.style.display = uiSettings.showPageUI ? 'block' : 'none';
        floatButton.style.backgroundColor = uiSettings.uiColor;
    }

    if (control) {
        if (uiSettings.darkMode) {
            control.classList.add('dark-mode');
        } else {
            control.classList.remove('dark-mode');
        }
    }
}

// 当DOM加载完成后创建UI
if (document.readyState !== 'loading') {
    const ui = createControlUI();
    window.webauthnHookUI = ui;
} else {
    document.addEventListener('DOMContentLoaded', function() {
        const ui = createControlUI();
        window.webauthnHookUI = ui;
    });
}

console.log('[WebAuthn钩子] WebAuthn 钩子已安装成功');