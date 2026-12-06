# Passkey 是什么？

第一次在网站上添加 Passkey 时，手机、电脑或安全密钥会创建一对密钥。**私钥由认证器管理，网站登记对应的公钥。** 下次登录，网站发来一个新的随机值，认证器用原来的私钥签名，网站用保存的公钥验签。这个随机值叫 `challenge`。 [FIDO Alliance Passkeys](https://fidoalliance.org/passkeys/)

**WebAuthn** 是网页使用这种凭证的标准。**浏览器**负责把网站的请求交给认证器，并把结果送回网页。**认证器**负责管理密钥、确认用户操作和签名。它可以来自系统、密码管理器或 FIDO2 安全密钥。指纹、面容或 PIN 用来确认用户当前可以使用这份凭证。 [W3C WebAuthn](https://www.w3.org/TR/webauthn-3/)

以下用同一个例子。小林在 `https://login.example.com` 上给自己的账号添加 Passkey。网站配置的 **RP ID** 是 `example.com`，它标识凭证属于哪个网站。**Origin** 是当前网页的来源，这里是 `https://login.example.com`。注册和登录时，服务端都会按配置检查这两个值。

## 注册：生成凭证，登记公钥

小林点击「添加 Passkey」。网站先下发注册选项。`rp.id` 是网站标识，`user.id` 是账号标识，`alg: -7` 表示 ES256。

**网站 → 浏览器，注册选项 JSON**

```json
{
  "rp": {
    "id": "example.com",
    "name": "Example"
  },
  "user": {
    "id": "ZXhhbXBsZS11c2VyLTAx",
    "name": "xiaolin",
    "displayName": "小林"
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
3. **网站**收到 `clientDataJSON` 和 `attestationObject`。它校验这次注册的上下文，从 `attestationObject` 中取出凭证 ID 和公钥，绑定到小林的账号。以后拿到同一个凭证 ID，就能找到对应公钥。 [W3C 创建凭证](https://www.w3.org/TR/webauthn-3/#sctn-createCredential) · [服务端注册验证](https://www.w3.org/TR/webauthn-3/#sctn-registering-a-new-credential)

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

`attestationObject` 是一个 CBOR 对象。`authData` 里有凭证数据，其中公钥使用 `COSE_Key` 格式。`fmt` 和 `attStmt` 表示证明类型和内容。以源码里的两种形式为例，`none` 的证明声明为空，`packed` 自证明可以用这把凭证自己的公钥验签。 [W3C 注册证明](https://www.w3.org/TR/webauthn-3/#sctn-attestation)

## 登录：签这一次的消息

下次小林点击「使用 Passkey 登录」。网站给出**新的** `challenge`。这个示例已选定账号，所以 `allowCredentials` 指向注册时的同一个凭证 ID。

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
2. **认证器**执行 `getAssertion`。选中小林已有的凭证，按要求确认用户操作，生成 `authenticatorData`，再用原来的私钥签名。
3. **网站**收到 `assertion`（认证断言）。通过凭证 ID 查到小林的账号和公钥，再核对本次的 challenge、来源、RP ID 和所需的用户验证结果。签名验证通过后，网站消费 challenge 并建立会话。 [W3C 验证断言](https://www.w3.org/TR/webauthn-3/#sctn-verifying-assertion)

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
| `response.authenticatorData` | 检查 RP ID 的哈希和认证器报告的状态，包括是否完成用户验证。 |
| `response.signature` | 用已登记的公钥验签。 |
| `response.userHandle` | 若返回该字段，核对它对应的账号与凭证记录是否一致。 |

实际签名覆盖的是 **`authenticatorData` 拼接 `SHA-256(clientDataJSON)`**。服务端用浏览器返回的原始 `clientDataJSON` 字节计算哈希，然后按相同方式拼接，再验签。 [W3C 认证器数据](https://www.w3.org/TR/webauthn-3/#sctn-authenticator-data)

## 密钥和签名的关键代码

下面是 Node 里的三步。它们对应生成密钥、用私钥签名、用公钥验签三个运算。`message` 表示待签字节，实际网站验签时用的是它登记过的公钥。

```js
import { generateKeyPairSync, sign, verify } from 'node:crypto'

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
const signature = sign('sha256', message, { key: privateKey, dsaEncoding: 'der' })
const valid = verify('sha256', message, publicKey, signature)
```

| 源码 | 对应哪一步 |
| --- | --- |
| [generate-passkey.mjs](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/generate-passkey.mjs:200) | 生成 P-256 密钥对。软件包里公钥用 SPKI 表示，私钥用 PKCS#8 表示。 |
| [create-registration-attestation.mjs](/Users/moli/Workspace/webAuthn/create-registration-attestation.mjs:38) | 导入已有私钥，核对派生公钥，再生成注册用的自证明。 |
| [sign-passkey.mjs](/Users/moli/Workspace/Blockchain/brush/app/brush-app-renderer/scripts/sign-passkey.mjs:86) | 导入已有私钥，用它生成登录签名。ES256 断言中的 ECDSA 签名用 DER 编码。 |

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
