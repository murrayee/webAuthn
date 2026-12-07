# Passkey 原理与实现

Passkey（通行密钥）是网站用来登录的一种公钥凭证。**注册时生成密钥对，登录时用私钥签名，网站用登记过的公钥验签。** 私钥由认证器或凭证提供方管理。 [FIDO Alliance Passkeys](https://fidoalliance.org/passkeys/) · [W3C WebAuthn](https://www.w3.org/TR/webauthn-3/)

## 术语

| 术语 | 含义 |
| --- | --- |
| **WebAuthn** | W3C 的网页公钥认证标准。定义浏览器的注册与登录方法，以及服务端怎么验证响应。 |
| **Authenticator（认证器）** | 创建、管理和使用凭证的组件，例如系统凭证提供方、密码管理器或 FIDO2 安全密钥。 |
| **RP（依赖方）** | 接入登录的网站服务。`RP ID` 是凭证所属的域名标识，例如 `example.com`。 |
| **Origin（来源）** | 网页的协议、主机和端口，例如 `https://login.example.com`。 |
| **Challenge（挑战值）** | 网站为一次注册或登录生成的随机值，用于把响应对应到本次请求。 |
| **Credential ID（凭证 ID）** | 认证器生成的凭证标识。网站按它查询注册时保存的公钥。 |
| **User Handle（用户句柄）** | 网站给账号分配的稳定标识，对应注册时的 `user.id`。一个账号可以登记多个凭证。 |
| **Attestation（注册证明）** | 注册环节的证明信息。`attestationObject` 包含认证器数据、证明格式和证明声明。 |
| **Assertion（认证断言）** | 登录结果，包含凭证 ID、客户端数据、认证器数据和本次签名。 |
| **UP / UV** | UP 表示用户在场。UV 表示认证器完成了本地用户验证，例如 PIN、指纹或面容验证。 |

## 生成密钥对

`generate-passkey.mjs` 使用 Node.js 内置的 `node:crypto`。`prime256v1` 是 P-256 在这套 API 中的名称。生成器随机选取私钥 `d`，再按曲线参数计算公钥点 `Q = dG`。两把钥匙都以 `KeyObject` 返回。 [生成密钥源码](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/generate-passkey.mjs:203) · [Node.js 密钥生成 API](https://nodejs.org/api/crypto.html#cryptogeneratekeypairsynctype-options)

```js
const { publicKey, privateKey } = generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
});
```

源码把公钥保存为 **SPKI**，把私钥保存为 **PKCS#8**。两种格式规定密钥的二进制结构。Base64 把那些字节表示成文本，便于存进 JSON。私钥导出的关键调用如下。 [公钥导出](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/generate-passkey.mjs:191) · [私钥导出](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/generate-passkey.mjs:212)

```js
privateKey.export({ format: 'der', type: 'pkcs8' }).toString('base64')
```

**本地软件生成的密钥包**

这是 `generate-passkey.mjs` 输出中与密钥直接相关的字段。这里沿用上面的示例公钥和凭证 ID 来对照字段。公钥的二进制结构是 SPKI，私钥的结构是 PKCS#8，软件包里两者用普通 Base64 表示。浏览器返回给网站的注册响应里只有公开凭证数据。 [本地输出结构](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/generate-passkey.mjs:212)

```json
{
  "rpId": "example.com",
  "origin": "https://login.example.com",
  "userHandle": "ZXhhbXBsZS11c2VyLTAx",
  "credentialId": "e2hTdJP96EeHURwF4Cvat0VSAaQ",
  "keyPair": {
    "publicKey": "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEUeeJ0U4/SfF+E2T/+BLtPu3ztzpntiO9Phc3yZUL+bAhz9UC3alFAKxPZ2sRWJespUdmhDsMeoYM1Sy9g05haA==",
    "privateKey": "<Base64 编码的 PKCS#8 私钥>"
  }
}
```

## 注册：生成凭证，登记公钥

注册需要网站发出新的 `challenge`，同时指定 `rp.id`、`user.id` 和允许的算法。这个原生 WebAuthn 示例要求创建可发现的凭证，`alg: -7` 表示 ES256。

**网站 → 浏览器，注册选项 JSON**

```json
{
  "rp": {
    "id": "example.com",
    "name": "Example"
  },
  "user": {
    "id": "ZXhhbXBsZS11c2VyLTAx",
    "name": "demo-user",
    "displayName": "Demo User"
  },
  "challenge": "ddpx-GBaCMkNNp1fMJWK7hLcQgiDENPT",
  "pubKeyCredParams": [
    {
      "type": "public-key",
      "alg": -7
    }
  ],
  "authenticatorSelection": {
    "residentKey": "required",
    "userVerification": "required"
  },
  "attestation": "none"
}
```

前端把 JSON 里的 Base64URL 字段解码成字节，再调用原生方法。 [W3C 注册选项的 JSON 格式](https://www.w3.org/TR/webauthn-3/#sctn-parseCreationOptionsFromJSON)

```js
const registrationOptions = PublicKeyCredential.parseCreationOptionsFromJSON(registrationOptionsJSON)
const credential = await navigator.credentials.create({ publicKey: registrationOptions })
```

1. **浏览器**检查当前页面来源和 RP ID，并生成 `clientDataJSON`。它包含操作类型 `webauthn.create`、本次 challenge 和页面来源。浏览器把这段数据的哈希以及注册选项交给认证器。
2. **认证器**执行 `makeCredential`。在用户确认后，生成一对密钥和一个 `credentialId`。它保管私钥，把公开的凭证数据交回浏览器。
3. **网站**收到 `clientDataJSON` 和 `attestationObject`。它校验这次注册的上下文，从 `attestationObject` 中取出凭证 ID 和公钥，绑定到 `user.id` 对应的账号。以后拿到同一个凭证 ID，就能找到对应公钥。 [W3C 创建凭证](https://www.w3.org/TR/webauthn-3/#sctn-createCredential) · [服务端注册验证](https://www.w3.org/TR/webauthn-3/#sctn-registering-a-new-credential)

**浏览器 → 网站，注册结果 JSON**

下面展示 `credential.toJSON()` 的结构。尖括号标注省略的二进制字段，公钥使用临时生成的示例值。 [W3C 注册响应 JSON](https://www.w3.org/TR/webauthn-3/#dictdef-registrationresponsejson)

```json
{
  "id": "e2hTdJP96EeHURwF4Cvat0VSAaQ",
  "rawId": "e2hTdJP96EeHURwF4Cvat0VSAaQ",
  "type": "public-key",
  "clientExtensionResults": {},
  "response": {
    "clientDataJSON": "eyJ0eXBlIjoid2ViYXV0aG4uY3JlYXRlIiwiY2hhbGxlbmdlIjoiZGRweC1HQmFDTWtOTnAxZk1KV0s3aExjUWdpREVOUFQiLCJvcmlnaW4iOiJodHRwczovL2xvZ2luLmV4YW1wbGUuY29tIiwiY3Jvc3NPcmlnaW4iOmZhbHNlfQ",
    "attestationObject": "<Base64URL 编码的 CBOR 数据>",
    "authenticatorData": "<Base64URL 编码的认证器数据>",
    "publicKey": "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEUeeJ0U4_SfF-E2T_-BLtPu3ztzpntiO9Phc3yZUL-bAhz9UC3alFAKxPZ2sRWJespUdmhDsMeoYM1Sy9g05haA",
    "publicKeyAlgorithm": -7,
    "transports": [
      "internal"
    ]
  }
}
```

### 注册证明怎么生成？

浏览器生成 `clientDataJSON`，其中有注册的 challenge、Origin 和类型 `webauthn.create`。认证器生成 `attestationObject`，它是一个包含三部分的 CBOR 对象。 [W3C 注册证明](https://www.w3.org/TR/webauthn-3/#sctn-attestation)

| 字段 | 内容 |
| --- | --- |
| `fmt` | 证明格式，例如 `none` 或 `packed`。 |
| `authData` | 认证器数据，包含 RP ID 哈希、凭证 ID 和 `COSE_Key` 格式的公钥。 |
| `attStmt` | 证明声明。`none` 的声明为空，`packed` 自证明包含算法和签名。 |

`generate-passkey.mjs` 的新密钥分支生成 `none` 格式。`create-registration-attestation.mjs` 用已有密钥生成 `packed` 自证明。它先导入 PKCS#8 私钥，从它派生 SPKI 公钥，再和包里存的公钥比较。 [新密钥的注册分支](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/generate-passkey.mjs:200) · [已有密钥的公私钥核对](/Users/moli/Workspace/webAuthn/create-registration-attestation.mjs:38)

```js
const publicKey = createPublicKey(privateKey);
if (
    publicKey.export({ format: 'der', type: 'spki' }).toString('base64') !==
    passkey.keyPair.publicKey
) {
    throw new Error('Private and public keys in the passkey package differ');
}
```

`packed` 自证明使用凭证私钥签署注册时的 `authData` 与 `SHA-256(clientDataJSON)` 的拼接结果。签名位于 `attStmt.sig`。服务端用这次注册响应里的凭证公钥验签，同时检查注册 challenge、来源和账号上下文，之后才登记公钥。到了登录阶段，服务端用已经登记的那份公钥验签。 [W3C Packed Attestation](https://www.w3.org/TR/webauthn-3/#sctn-packed-attestation)

## 登录：签这一次的消息

登录时网站发出**新的** `challenge`。示例按已选定的账号登录，`allowCredentials` 带着注册时的同一个凭证 ID。让认证器选择账号的流程可以省略 `allowCredentials`。

**网站 → 浏览器，登录选项 JSON**

```json
{
  "rpId": "example.com",
  "challenge": "lvI4Dw_jB8XpeL3qSLOUzcQiUCkaVMe4",
  "allowCredentials": [
    {
      "type": "public-key",
      "id": "e2hTdJP96EeHURwF4Cvat0VSAaQ"
    }
  ],
  "userVerification": "required"
}
```

```js
const authenticationOptions = PublicKeyCredential.parseRequestOptionsFromJSON(authenticationOptionsJSON)
const assertion = await navigator.credentials.get({ publicKey: authenticationOptions })
```

1. **浏览器**生成这次的 `clientDataJSON`，类型变成 `webauthn.get`。它把数据的哈希和 RP ID 交给认证器。
2. **认证器**执行 `getAssertion`。选中已有凭证，按要求确认用户操作，生成 `authenticatorData`，再用原来的私钥签名。
3. **网站**收到 `assertion`（认证断言）。通过凭证 ID 查到账号和公钥，再核对本次的 challenge、来源、RP ID 和所需的用户验证结果。签名验证通过后，网站消费 challenge 并建立会话。 [W3C 验证断言](https://www.w3.org/TR/webauthn-3/#sctn-verifying-assertion)

**浏览器 → 网站，登录断言 JSON**

```json
{
  "id": "e2hTdJP96EeHURwF4Cvat0VSAaQ",
  "rawId": "e2hTdJP96EeHURwF4Cvat0VSAaQ",
  "type": "public-key",
  "clientExtensionResults": {},
  "response": {
    "clientDataJSON": "eyJ0eXBlIjoid2ViYXV0aG4uZ2V0IiwiY2hhbGxlbmdlIjoibHZJNER3X2pCOFhwZUwzcVNMT1V6Y1FpVUNrYVZNZTQiLCJvcmlnaW4iOiJodHRwczovL2xvZ2luLmV4YW1wbGUuY29tIiwiY3Jvc3NPcmlnaW4iOmZhbHNlfQ",
    "authenticatorData": "<Base64URL 编码的认证器数据>",
    "signature": "<Base64URL 编码的 DER 签名>",
    "userHandle": "ZXhhbXBsZS11c2VyLTAx"
  }
}
```

解码 `response.clientDataJSON` 后，可以直接看到这次登录的 challenge 和页面来源。 [W3C 登录响应 JSON](https://www.w3.org/TR/webauthn-3/#dictdef-authenticationresponsejson)

```json
{
  "type": "webauthn.get",
  "challenge": "lvI4Dw_jB8XpeL3qSLOUzcQiUCkaVMe4",
  "origin": "https://login.example.com",
  "crossOrigin": false
}
```

| 断言字段 | 网站怎么用 |
| --- | --- |
| `id` | 查找注册时保存的公钥和账号。 |
| `response.clientDataJSON` | 检查 challenge、网页来源和本次操作的类型。 |
| `response.authenticatorData` | 检查 RP ID 的哈希、UP 和按策略要求的 UV，还可读取签名计数器。 |
| `response.signature` | 用已登记的公钥验签。 |
| `response.userHandle` | 若返回该字段，核对它对应的账号与凭证记录是否一致。 |

### 断言里的签名是怎么生成的？

`clientDataJSON` 来自浏览器，包含 challenge、Origin 和类型 `webauthn.get`。`authenticatorData` 来自认证器，基本结构是 32 字节的 RP ID 哈希、1 字节标志位和 4 字节计数器。认证器签的是 **`authenticatorData` 拼接 `SHA-256(clientDataJSON)`**。服务端对原始 `clientDataJSON` 字节做同样的哈希及拼接，再用登记过的公钥验签。 [W3C 认证器数据](https://www.w3.org/TR/webauthn-3/#sctn-authenticator-data) · [W3C 断言签名](https://www.w3.org/TR/webauthn-3/#sctn-op-get-assertion)

`sign-passkey.mjs` 先导入本地软件包里的 PKCS#8 私钥，检查曲线和公私钥是否匹配。以下是导入的关键调用。 [私钥导入源码](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/sign-passkey.mjs:86)

```js
const privateKey = createPrivateKey({
    key: Buffer.from(keyPair.privateKey, 'base64'),
    format: 'der',
    type: 'pkcs8',
});
```

签名使用 Node 的 `sign()`。下面只保留密码运算调用，`message` 表示待签的字节。`sign()` 按 SHA-256 处理消息，再把 ECDSA 的 `r` 和 `s` 编成 ASN.1 DER。断言里的 `signature` 字段用 Base64URL 表示这些字节。 [签名源码](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/sign-passkey.mjs:120) · [Node.js 签名编码](https://nodejs.org/api/crypto.html#cryptosignalgorithm-data-key-callback)

```js
const signature = sign('sha256', message, { key: privateKey, dsaEncoding: 'der' });
```

上面的注册和登录 JSON 走原生方法，`userVerification: 'required'` 要求设备级用户验证。两份本地软件工具收到这个要求会报错。 [注册工具的验证条件](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/generate-passkey.mjs:89) · [登录工具的验证条件](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/sign-passkey.mjs:71)

## P-256、ECDSA 和比特币

**P-256 是曲线，ECDSA 是签名算法。** 生成密钥时选一个随机整数 `d` 当私钥，在选定曲线上用基点 `G` 算出公钥 `Q = dG`。P-256 也叫 `secp256r1`，在 Node 的代码中写作 `prime256v1`。WebAuthn 的 ES256 结合了 P-256、ECDSA 和 SHA-256。 [NIST ECDSA 标准](https://csrc.nist.gov/pubs/fips/186-5/final)

| 用在哪 | 曲线 | 签名算法 |
| --- | --- | --- |
| WebAuthn 的 ES256 | `secp256r1`（P-256） | ECDSA |
| 比特币传统交易 | `secp256k1` | ECDSA |
| 比特币 Taproot | `secp256k1` | Schnorr |

两条曲线都能写出 `Q = dG`，代入的基点、阶和曲线参数不同。 [SEC 2 曲线参数](https://www.secg.org/sec2-v2.pdf#page=13) · [比特币 BIP 340](https://bips.dev/340/)

## 量子计算与 Passkey 的算法迁移

给出公钥 `Q` 和基点 `G`，要求反推出 `d`，叫做**椭圆曲线离散对数问题**。足够强的容错量子计算机可以用 Shor 算法求解它。针对 P-256 和 `secp256k1` 的相关论文给出的是特定硬件假设下的资源估算。 [P-256 研究](https://arxiv.org/abs/2603.28627) · [secp256k1 研究](https://journals.aps.org/prxquantum/abstract/10.1103/j3xf-bw18)

**后量子数字签名**指为抵御已知量子计算攻击而设计的数字签名算法。NIST 已将基于模块格的 **ML-DSA** 定为数字签名标准。把 ML-DSA 接入 WebAuthn 的方案目前是公开草案，实际可用性取决于浏览器、认证器和服务端的支持。 [NIST FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) · [ML-DSA for Web Authentication 草案](https://datatracker.ietf.org/doc/draft-vitap-ml-dsa-webauthn/)

**迁移的是登录凭证使用的算法和密钥。** 比如，上面的 `alg: -7` 表示 ES256，这份凭证的公钥是 P-256 公钥。改用 ML-DSA 时，网站在注册选项 `pubKeyCredParams` 中声明支持新算法。浏览器和认证器支持时，认证器生成一对新的 ML-DSA 密钥，网站为同一个账号登记新的凭证 ID、公钥和算法。旧凭证仍使用原来的 ES256 公钥验签。新凭证验证可用后，网站可以按迁移策略停用旧凭证。 [W3C 注册参数与算法](https://www.w3.org/TR/webauthn-3/#dictdef-publickeycredentialcreationoptions) · [NIST 后量子迁移报告](https://csrc.nist.gov/pubs/ir/8547/final)

## 参考资料

| 文档 | 可以查什么 |
| --- | --- |
| [FIDO Alliance Passkeys](https://fidoalliance.org/passkeys/) | Passkey 的定义、设备绑定与同步、跨设备登录。 |
| [W3C WebAuthn Level 3](https://www.w3.org/TR/webauthn-3/) | `create()`、`get()`、注册和登录响应的字段、来源校验和验签规则。 |
| [Node.js Crypto](https://nodejs.org/api/crypto.html#cryptogeneratekeypairsynctype-options) | 本文代码中的 `generateKeyPairSync`、`sign`、`verify`，以及密钥和签名编码。 |
| [NIST FIPS 186-5](https://csrc.nist.gov/pubs/fips/186-5/final) · [SEC 2](https://www.secg.org/sec2-v2.pdf#page=13) · [BIP 340](https://bips.dev/340/) | NIST 是美国国家标准与技术研究院。FIPS 186-5 定义 ECDSA，SEC 2 给出两条曲线的参数，BIP 340 说明比特币用的 Schnorr。 |
| [P-256 量子研究](https://arxiv.org/abs/2603.28627) · [secp256k1 量子研究](https://journals.aps.org/prxquantum/abstract/10.1103/j3xf-bw18) | 两条曲线在各自的硬件假设下，需要多少量子资源。 |
| [NIST FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) · [NIST IR 8547](https://csrc.nist.gov/pubs/ir/8547/final) · [WebAuthn ML-DSA 草案](https://datatracker.ietf.org/doc/draft-vitap-ml-dsa-webauthn/) | ML-DSA 数字签名标准、算法迁移建议和 WebAuthn 接入提案。 |
