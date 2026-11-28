---
type: 制度设计
projects: [Project-SEKAITREE]
navbox: Project-SEKAITREE制度
status: stub
---

# STChain

**STChain** 是由[邵循子](../../01-人物/邵循子.md)主导架构设计、面向多元宇宙的原生央行数字货币（CBDC-Native）主权金融许可联盟链。作为世界树跨界金融体系的底层结算总账，STChain 以世界树中央银行 [STReserve](./STReserve.md) 为唯一根节点、以各接入世界的主权金融机构为验证节点，统一承载[世界树元（STY）](./世界树元（STY）.md)双层发行清算、跨界外汇市场 [STForex](./STForex.md) 成交交割、各世界法币合规上链映射以及商业智能合约执行。

在网络与治理边界上，STChain 采用**双网分侧接入架构**：节点间底层主权共识广播运行于物理隔离的神明政务专网 [DivineNet](../../02-技术/Project-SEKAITREE/DivineNet.md)，面向民用金融机构、商业企业与终端应用的公共 API 则独立部署于民用骨干网 [STNet](../../02-技术/Project-SEKAITREE/STNet.md)，由应用层鉴权与权限隔离严格管控数据边界。

| 项目 | 内容 |
| --- | --- |
| **定位** | 多元宇宙 CBDC-Native 主权金融许可联盟链 |
| **根节点** | [STReserve](./STReserve.md)（世界树中央银行） |
| **验证节点** | 各接入世界的主权金融机构 |
| **网络接入架构** | 双网分侧接入（[DivineNet](../../02-技术/Project-SEKAITREE/DivineNet.md) 底层共识 ／ [STNet](../../02-技术/Project-SEKAITREE/STNet.md) 公共 API） |
| **核心承载业务** | `wSTY` / `rSTY` 清算、[STForex](./STForex.md) 汇兑、`CaaS` 合规合约结算 |
| **监管机关** | 世界树管理廷金融管理厅（简称 ST 金融管理厅） |

---

## 联盟链治理与双网分侧边界

> 参见：[DivineNet](../../02-技术/Project-SEKAITREE/DivineNet.md) · [STNet](../../02-技术/Project-SEKAITREE/STNet.md) · [STReserve](./STReserve.md)

STChain 并非匿名无许可公链，而是严格遵循主权金融治理逻辑的**两级许可联盟链**：

- **根节点与验证节点制衡**：[STReserve](./STReserve.md) 作为根节点掌握 `wSTY` 铸销、货币政策合约参数更新及核心清算规则维护权限；各接入世界的主权金融机构（如各国中央银行或经本世界管理廷授权的货币主管机关）则作为验证节点参与共识出块与账本核验，保障跨界总账既具备中心化终局清算效率，又享有多元宇宙主权机构共同见证的公信力；
- **双网分侧接入隔离**：STChain 的节点间底层通信与共识出块严格约束在 [DivineNet](../../02-技术/Project-SEKAITREE/DivineNet.md) 内进行，与 [STNet](../../02-技术/Project-SEKAITREE/STNet.md) 在物理光路与网络路由层完全零互通；面向凡俗银行、商户钱包、券商及 `CaaS` 节点的公共 API 与状态查询面则独立布设于 [STNet](../../02-技术/Project-SEKAITREE/STNet.md) 侧，经由严格的应用层身份鉴权与交易签名校验向底层清算引擎提交合规请求。

---

## 各世界法币双轨入网制度

> 参见：[STForex](./STForex.md) · [STSO 302](./STSO%20302.md)

依照《ST 法币清算协定》，凡拟参与跨世界外汇兑换的各世界报备法币，均须先以合规代币形式“入网”进入 STChain。考虑到多元宇宙不同接入世界的金融信息化水平差异巨大，STChain 设立了兼容现代数字货币与传统实体货币的**双轨入网制度**：

| 对比维度 | 轨道一：已建 CBDC 跨链桥模式 | 轨道二：实体货币双牌照托管模式 |
| --- | --- | --- |
| **适用对象** | 已建成成熟本国或本世界法定数字货币（CBDC）系统的接入世界 | 仍处于实体纸币、金属铸币等传统实体货币时代的接入世界 |
| **执行主体** | 经审计认证的自动化智能合约跨链桥 | 同时持有 **ST 金融管理厅**与**本世界管理廷**双重颁发特许牌照的代理金融机构 |
| **上链铸币机制** | 遵循确定性双向锚定规则：在原链定向**销毁**（或锁定）指定额度本币 CBDC，同时在 STChain 上**铸造**完全等值的对应法币代币 | 代理机构实库封存实体货币，为每批次/单位实体货币生成**唯一可识别编号**，向 ST 金融管理厅与本世界管理廷完成双向申报后，凭编号在 STChain 铸造对应实体货币映射代币 |
| **逆向出链赎回** | 在 STChain 销毁映射代币后，跨链桥自动在原链等额释放或重铸本币 CBDC，全程双向可逆 | 代理机构在 STChain 销毁对应代币并完成双向核销申报后，方可解除金库封存释放对应编号的实体货币 |

---

## CaaS 合规契约与仲裁治理生态

> 参见：[STNet](../../02-技术/Project-SEKAITREE/STNet.md) · [GitHub.st](../../02-技术/Project-SEKAITREE/GitHub.st.md) · [STCard](./STCard.md)

伴随跨界电商交易仲裁、信用卡与消费信贷、跨宇宙航运保险及复杂商事合同在 STChain 上大规模落地，市场对安全、标准且符合多法域监管要求的智能合约产生了巨量需求，由此催生出一整套环环相扣的合约治理生态：

- **合约即服务（`CaaS`）按量计费市场**：专门的 **`CaaS`**（Contract as a Service）服务商面向商业主体提供符合世界树管理廷与各接入世界法律法规的标准化智能合约与定制开发服务，并按合约实际调用量计费；卡组织 [STCard](./STCard.md) 亦以 `CaaS` 形态向交易双方提供标准资金托管、仲裁与限时撤回合约；
- **开源契约协作与许可规范**：各大商业银行、金融机构与 `CaaS` 服务商普遍依托合资代码与契约托管平台 [GitHub.st](../../02-技术/Project-SEKAITREE/GitHub.st.md)（STNet 公开区）公开核心合约模板，并遵循由跨界极客与法务工程师发起的 **`FCP`**（Free Contract Project，自由契约计划）及 **`FPL`**（FCP Public License）开源许可规范，以代码透明与社区口碑争夺行业标准话语权；
- **第三方审计与官办仲裁兜底**：围绕开源与商用合约，形成了独立于开发方的**第三方合约审计机构**，负责对上线合约进行漏洞审查与合规鉴证；同时由 **ST 金融管理厅**牵头设立**官办智能合约仲裁机构**，在极端技术异常、法域冲突或复杂履约争议发生时提供具有跨界强制执行力的终局裁决。

---

## 参见

- [STReserve](./STReserve.md)
- [世界树元（STY）](./世界树元（STY）.md)
- [STForex](./STForex.md)
- [STCard](./STCard.md)
- [STSO 302](./STSO%20302.md)
- [DivineNet](../../02-技术/Project-SEKAITREE/DivineNet.md)
- [STNet](../../02-技术/Project-SEKAITREE/STNet.md)
- [GitHub.st](../../02-技术/Project-SEKAITREE/GitHub.st.md)

---

### Navbox · Project-SEKAITREE制度

- **宪制与条约**：[世界树管理廷](./世界树管理廷.md) · [世界树协定](./世界树协定.md) · [浅草公约](./浅草公约.md)
- **交通、枢纽与通关**：[世界树交通安全局（ST交安局）](./世界树交通安全局（ST交安局）.md) · [世界树内交通](./世界树内交通.md) · [世界树内枢纽](./世界树内枢纽.md) · [跨界CIQ通关规范](./跨界CIQ通关规范.md) · [Sekai Alliance](./Sekai%20Alliance.md)
- **通信、金融与团体**：[STelecom](./STelecom.md) · [STReserve](./STReserve.md) · [世界树元（STY）](./世界树元（STY）.md) · **STChain** · [STForex](./STForex.md) · [STSO 302](./STSO%20302.md) · [STCard](./STCard.md) · [ZeroTick](./ZeroTick.md)
