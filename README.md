# LCT Hub — Library Credits (LCT)

**LCT Hub** is a full-stack Web3 application powered by a fixed-supply ERC-20 smart contract (`LibraryCreditToken`), **MetaMask**, **Hardhat Local**, and **ethers.js 6.13.5**. It provides real wallet connectivity, reading reward awards, direct token transfers, delegated spending allowances (`approve` / `transferFrom`), balance inspection, and a live on-chain transaction ledger.

---

## Project & Team Information

- **Project Name:** LCT Hub — Library Credits (LCT)
- **Institution:** Sushila Devi Bansal College of Technology
- **Department:** Computer Science & Engineering (CSE)
- **Class / Semester:** CS-A, 5th Semester
- **GitHub Repository:** https://github.com/Adarsh-Kumar-Online/lct-hub
- **Live Networks:** Ethereum Sepolia (`chainId: 11155111`) & Hardhat Local (`chainId: 31337`)

### Deployed Contract Record

| Network | Chain ID | Contract Address | Deploy Details |
| :--- | :---: | :--- | :--- |
| **Ethereum Sepolia** | `11155111` | [`0xbD18c1B2CF220B7557a2857543d363546F2c2D10`](https://sepolia.etherscan.io/address/0xbD18c1B2CF220B7557a2857543d363546F2c2D10) | Block `12436224` · [Tx on Etherscan](https://sepolia.etherscan.io/tx/0x045b1ea92cde08e3a5994ba5223d56673c17e26a990fe091aacb987415bc8af1) · Gas `3,525,137` |
| **Hardhat Local** | `31337` | `0x5FbDB2315678afecb367f032d93F642f64180aa3` | Regenerated on each local node run via `npm run deploy:local` |

| # | Name | Enrollment Number | Designation |
| :---: | :--- | :--- | :--- |
| 1 | **Adarsh Kumar** | `0829CS241014` | Group Leader |
| 2 | Akanksha Sen | `0829CS241019` | Team Member |
| 3 | Akash Patel | `0829CS241020` | Team Member |
| 4 | Anchal Kushwaha | `0829CS241028` | Team Member |
| 5 | Disha Singh Parmar | `0829CS241062` | Team Member |

---

## Tech Stack

| Layer | Technology / Version |
| :--- | :--- |
| **Smart Contract** | Solidity `0.8.20` |
| **Token Standard** | `@openzeppelin/contracts` `5.2.0` (`ERC20`) |
| **Development Network** | Hardhat `2.26.3` (`@nomicfoundation/hardhat-toolbox` `5.0.0`, pinned `hardhat-ethers` `3.0.8`, `hardhat-chai-matchers` `2.0.8`, `hardhat-ignition-ethers` `0.15.10` for `ethers` `6.13.5` peer compatibility) |
| **Runtime** | Node.js `22.x+` compatible |
| **Frontend Web3** | `ethers.js` `6.13.5` (static HTML / CSS / Vanilla JS, zero build step) |
| **Wallet Integration** | MetaMask (`window.ethereum`) |
| **Supported Networks** | Ethereum Sepolia (`11155111`) & Hardhat Local (`31337`, RPC `http://127.0.0.1:8545`) |

---

## Key Features

- **Fixed-Supply ERC-20 Smart Contract (`LibraryCreditToken.sol`)**
  - Name: `Library Credits` · Symbol: `LCT` · Decimals: `18`
  - Fixed total supply of `1,000,000 LCT`, minted once to the deployer account (`msg.sender`) in the constructor.
  - Strictly minimal: no `mint`, no `burn`, no `payable` / checkout functions, and no `Ownable` admin privileges.
- **Modern Responsive Web Interface**
  - Crisp Light Mode (default) and Obsidian Dark Mode toggle persisted in `localStorage`.
  - Sticky header with live network pill, one-click switch to **Hardhat Local (`31337`)**, wallet connect / copy / disconnect controls, and automatic status banners (missing MetaMask, missing `ethers.js`, wrong network, or stale/undeployed contract verified via `provider.getCode()`).
  - 4-card KPI strip displaying **Token Info**, **Connected Balance** (live refresh), **Fixed Total Supply**, and **Active Contract**.
  - Full-width color-coded 4-tab primary menu responsive down to mobile viewports (`375px`).
- **Four Core Modules**
  1. **Reading Rewards:** Select from 3 challenge presets (*Semester Reading Sprint* — 10 LCT, *Peer Book Review Spotlight* — 15 LCT, *Responsible Return Streak* — 25 LCT), preview the award inside a confirmation modal (Cancel sends nothing; Confirm signs a real `transfer()` in MetaMask), and track challenge tags alongside confirmed transactions.
  2. **Credit Balance:** Send LCT with `transfer(to, amount)` using precision-safe BigInt `25%` / `50%` / `75%` / `Max` shortcuts, plus a read-only **Wallet Balance Lookup** calling live `balanceOf(address)`.
  3. **Assistant Authorization:** Grant `approve(spender, amount)`, revoke with a dedicated **Revoke Allowance (Set to 0)** button, query live remaining `allowance(owner, spender)` in the **Allowance Inspector**, and execute **Delegated Transfers** via `transferFrom(from, to, amount)` with live owner balance and allowance readouts.
  4. **Transaction Ledger:** Live on-chain `Transfer` and `Approval` event table merged with current-session pending/rejected attempts, real-time search, category filters (`All`, `Reward`, `Transfer`, `Approval`, `Delegated`, `Revoke`, `Rejected`), block numbers, and receipt gas used/fee.

> **Technical Note:** Reading challenge names are stored locally in the browser (`localStorage`, keyed by `chainId:contractAddress:txHash`) so the ledger displays friendly category labels without altering the minimal ERC-20 contract interface. The contract itself enforces standard on-chain ERC-20 balance and allowance rules (`ERC20InsufficientBalance`, `ERC20InsufficientAllowance`, `ERC20InvalidReceiver`, `ERC20InvalidSpender`).

---

## Project Structure

```text
.
├── contracts/
│   └── LibraryCreditToken.sol        # Minimal fixed-supply ERC-20 contract
├── test/
│   └── LibraryCreditToken.test.js    # 12 automated Hardhat unit & integration tests
├── scripts/
│   ├── deploy.js                     # Deploys contract & updates frontend config
│   └── export-config.js              # Exports compiled ABI + per-chain addresses
├── frontend/
│   ├── index.html                    # LCT Hub interface markup
│   ├── styles.css                    # Crisp Light / Obsidian Dark design system
│   ├── app.js                        # MetaMask + ethers.js 6.13.5 integration
│   └── config/
│       └── contract-config.js        # Public ABI, network metadata & deployed address
├── hardhat.config.js                 # Solidity 0.8.20 & Hardhat 2.26.3 configuration
├── package.json                      # Dependencies & npm scripts
├── package-lock.json                 # Locked dependency tree
├── .env.example                      # Optional env template (no real credentials)
├── .gitignore                        # Excludes node_modules/, cache/, artifacts/, .env
├── vercel.json                       # Static hosting configuration serving frontend/
└── README.md                         # Setup, usage, and verification guide
```

---

## Quick Start (Run Locally)

### Prerequisites
- **Node.js `22.x`+** and `npm`
- **MetaMask** browser extension (Chrome, Brave, Edge, or Firefox)

### 1. Install Dependencies

Extract the project ZIP (or clone your repository), open a terminal in the project root folder, and run:

```bash
npm ci
```

*(If `package-lock.json` is not used, run `npm install` instead.)*

### 2. Compile & Run Automated Tests

```bash
npm run compile
npm test
```

### 3. Start Local Hardhat Node (Terminal 1)

```bash
npm run node
```

Keep this terminal running. It starts a local Ethereum node at `http://127.0.0.1:8545` (`chainId: 31337`) and prints 20 disposable local accounts with test ETH.

### 4. Deploy `LibraryCreditToken` Locally (Terminal 2)

```bash
npm run deploy:local
```

This deploys `LibraryCreditToken`, prints the Contract Address, Chain ID (`31337`), Deployer Address, Transaction Hash, Block Number, Gas Used, and Total Supply (`1,000,000 LCT`), and automatically updates `frontend/config/contract-config.js`.

To regenerate `frontend/config/contract-config.js` manually from compiled artifacts:

```bash
npm run export-config
# Or set an explicit local address:
node scripts/export-config.js --chainId 31337 --address 0xYOUR_DEPLOYED_ADDRESS
```

### 5. Launch the Frontend (Terminal 3)

```bash
npm run serve
```

Open **`http://localhost:3000`** in your browser *(or run `npx http-server frontend -p 8080 -c-1 -a 127.0.0.1` and open `http://127.0.0.1:8080`)*.

> Always open `LCT Hub` through `http://localhost:3000` (not `file://`), as MetaMask blocks wallet injection on local file URLs.

---

## MetaMask Setup for Hardhat Local

1. Open MetaMask → **Network selector** → **Add a network manually**.
2. Fill in the local network parameters:
   - **Network Name:** `Hardhat Local`
   - **New RPC URL:** `http://127.0.0.1:8545`
   - **Chain ID:** `31337`
   - **Currency Symbol:** `ETH`
3. Save and switch MetaMask to **Hardhat Local**.
4. Import 3 disposable local accounts from Terminal 1 output (**Account #0** = Wallet A / Deployer, **Account #1** = Wallet B / Reader or Assistant, **Account #2** = Wallet C / Second Recipient) using MetaMask's **Import account** option.
5. **After restarting `npm run node`:** re-run `npm run deploy:local`, reload `http://localhost:3000`, and reset MetaMask's cached local nonces via **Settings → Developer tools → Delete activity and nonce data** *(older MetaMask: **Settings → Advanced → Clear activity tab data**)*.

*(Hardhat's default local accounts are publicly known for local development only—never use them on real networks.)*

---

## Automated Test Suite Coverage (12 / 12 Passing)

`test/LibraryCreditToken.test.js` validates all contract rules using Hardhat signers `A` (deployer), `B` (recipient/delegate), and `C` (second recipient):

1. Metadata (`Library Credits`, `LCT`, `18` decimals) and initial supply (`A = 1,000,000`, `B = 0`, `C = 0`).
2. Standard `transfer`: `A` sends `100 LCT` to `B` → `A = 999,900`, `B = 100`.
3. `approve`: `A` grants `B` allowance of `50 LCT` without altering balances.
4. Delegated `transferFrom`: `B` calls `transferFrom(A, C, 30)` → `A = 999,870`, `B = 100`, `C = 30`, `allowance(A, B) = 20`.
5. Exceeded allowance revert: `B` calls `transferFrom(A, C, 21)` → reverts with `ERC20InsufficientAllowance`.
6. Insufficient balance revert: `C` calls `transfer(B, 31)` → reverts with `ERC20InsufficientBalance`.
7. Allowance revocation: `A` calls `approve(B, 0)` → `allowance(A, B) = 0`, `totalSupply = 1,000,000`.
8. Zero-address rejection: `transfer`, `approve`, and `transferFrom` involving `ZeroAddress` revert with `ERC20InvalidReceiver` / `ERC20InvalidSpender`.
9. Reading reward transfer (`10 LCT` to `B`) and ABI audit confirming no `mint`, `burn`, `burnFrom`, `owner`, ownership transfer, or `payable` functions exist.
10. Full sequential end-to-end flow preserving exact balances and fixed total supply.
11. Unauthorized `transferFrom` without allowance reverts with `ERC20InsufficientAllowance`.
12. Direct ETH transfers to the contract revert (no `payable` fallback or `receive`).

---

## Interactive Walkthrough (Wallets A, B, C)

| # | Flow | Action in LCT Hub | Expected Outcome |
| :---: | :--- | :--- | :--- |
| 1 | Initial Supply | Connect Wallet A; inspect KPIs & lookup B, C | `Library Credits · LCT`, `1,000,000 LCT`; A=`1,000,000`, B=`0`, C=`0` |
| 2 | Direct Transfer | **Credit Balance:** A sends `100` LCT to B | Confirmed; A=`999,900`, B=`100`; logged as `Transfer` |
| 3 | Approve Allowance | **Assistant Authorization:** A approves B for `50` LCT | Confirmed; `allowance(A, B) = 50`; balances unchanged |
| 4 | Delegated Transfer | Switch to Wallet B; `transferFrom(A, C, 30)` | Confirmed; A=`999,870`, B=`100`, C=`30`; allowance=`20` |
| 5 | Exceeded Allowance | Wallet B attempts `transferFrom(A, C, 21)` | Reverts `ERC20InsufficientAllowance`; toast + `Rejected` ledger row |
| 6 | Insufficient Balance | Switch to Wallet C; attempts sending `31` LCT to B | Reverts `ERC20InsufficientBalance`; toast + `Rejected` ledger row |
| 7 | Revoke Allowance | Switch to Wallet A; click **Revoke Allowance (Set to 0)** for B | Confirmed; `allowance(A, B) = 0`; supply unchanged at `1,000,000` |
| 8 | Reward Cancel | **Reading Rewards:** select challenge, enter B & `10`, **Preview Award → Cancel** | Modal closes; zero MetaMask prompt; balances unchanged |
| 9 | Reward Award | **Reading Rewards:** **Preview Award → Confirm & Send via MetaMask** | Real `transfer()` confirms; B gains `10` LCT; logged as `Reward` |
| 10 | Wallet Rejection | Trigger any transaction and click **Reject** in MetaMask | Friendly rejection toast; `Rejected` ledger row; balances unchanged |

---

## Ethereum Sepolia Deployment & Static Hosting

The contract is deployed to **Ethereum Sepolia (`11155111`)** at [`0xbD18c1B2CF220B7557a2857543d363546F2c2D10`](https://sepolia.etherscan.io/address/0xbD18c1B2CF220B7557a2857543d363546F2c2D10). To redeploy on your own wallet:

1. Copy `.env.example` to `.env` and populate `SEPOLIA_RPC_URL` and a dedicated testnet-only `SEPOLIA_PRIVATE_KEY`.
2. Run `npm run compile` and `npm run deploy:sepolia` (`frontend/config/contract-config.js` updates automatically while preserving `31337`).
3. Host `frontend/` directly on Vercel (repo root with included `vercel.json`, or set Root Directory to `frontend` and Output Directory to `.`). No environment variables or `.env` file are required on Vercel.

---

## Troubleshooting

- **"No bytecode found at 0x..." banner:** Hardhat Local resets state whenever `npm run node` restarts. Run `npm run deploy:local` and refresh `http://localhost:3000`.
- **Nonce mismatch / transaction stuck in MetaMask:** Open **MetaMask → Settings → Developer tools → Delete activity and nonce data** *(older MetaMask: **Settings → Advanced → Clear activity tab data**)*.
- **MetaMask not detected:** Verify you opened `http://localhost:3000` (not `file://`) in a browser profile with MetaMask enabled.
- **Wrong network warning:** Click **Switch to Hardhat Local** in the banner; LCT Hub will switch chains or prompt `wallet_addEthereumChain` automatically.
- **`ethers.js` failed to load:** Ensure internet access is available so `cdn.jsdelivr.net` can serve `ethers@6.13.5`.

---

## Security & Cleanliness

- No private keys, recovery phrases, `.env` files, or secret RPC URLs are present anywhere in source code, frontend files, or config outputs.
- All user-supplied text, addresses, and error details in the frontend are rendered safely without raw HTML injection.
- `frontend/config/contract-config.js` stores only public ABI, network metadata, and deployed local contract address metadata.
