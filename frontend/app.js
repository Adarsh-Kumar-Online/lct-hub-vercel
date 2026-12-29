/* ============================================================================
 * LCT Hub — Library Credits (LCT) Web3 Platform (ethers.js 6.13.5 + MetaMask)
 * ============================================================================ */
(() => {
  "use strict";

  const THEME_STORAGE_KEY = "lct-theme";
  const DISCONNECT_FLAG_KEY = "lct-wallet-disconnected";
  const META_STORAGE_PREFIX = "lct-tx-meta-v1:";
  const TRANSFER_FROM_SELECTOR = "0x23b872dd";
  const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

  const READING_CHALLENGES = [
    {
      id: "semester-reading-sprint",
      title: "Semester Reading Sprint",
      category: "Reading",
      reward: "10",
      tone: "emerald",
      description:
        "Recognize consistent term reading progress across the semester.",
      svgPath:
        '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path>',
    },
    {
      id: "peer-book-review-spotlight",
      title: "Peer Book Review Spotlight",
      category: "Community",
      reward: "15",
      tone: "indigo",
      description:
        "Celebrate thoughtful book reviews and peer recommendations shared with campus readers.",
      svgPath:
        '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path><path d="M8 9h8"></path><path d="M8 13h5"></path>',
    },
    {
      id: "responsible-return-streak",
      title: "Responsible Return Streak",
      category: "Stewardship",
      reward: "25",
      tone: "cyan",
      description:
        "Acknowledge timely returns and reliable stewardship across multiple borrowing cycles.",
      svgPath:
        '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path><path d="m9 12 2 2 4-4"></path>',
    },
  ];

  const config = window.LCT_CONFIG || {
    contractName: "LibraryCreditToken",
    tokenName: "Library Credits",
    tokenSymbol: "LCT",
    decimals: 18,
    initialSupply: "1000000",
    defaultChainId: 31337,
    networks: {},
    abi: [],
  };

  const state = {
    ethersAvailable: Boolean(window.ethers),
    hasMetaMask: Boolean(window.ethereum),
    provider: null,
    signer: null,
    readContract: null,
    writeContract: null,
    account: null,
    chainId: null,
    networkCfg: null,
    contractAddress: "",
    contractDeployed: false,
    tokenName: config.tokenName || "Library Credits",
    tokenSymbol: config.tokenSymbol || "LCT",
    decimals: Number(config.decimals || 18),
    totalSupplyRaw: null,
    connectedBalanceRaw: null,
    selectedChallengeId: READING_CHALLENGES[0].id,
    pendingAwardPreview: null,
    isTxPending: false,
    activeTxButtonId: null,
    ledgerFilter: "All",
    ledgerSearch: "",
    onChainEntries: [],
    sessionEntries: [],
    receiptCache: new Map(),
    listenersBound: false,
    isLoadingLedger: false,
    refreshTimer: null,
  };

  // ==========================================================================
  // DOM Helpers
  // ==========================================================================
  const $ = (id) => document.getElementById(id);

  function setVisible(el, visible) {
    if (!el) return;
    el.classList.toggle("hidden", !visible);
  }

  function truncateAddress(addr) {
    if (!addr || addr.length < 10) return addr || "—";
    return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
  }

  function truncateHash(hash) {
    if (!hash || hash.length < 14) return hash || "—";
    return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
  }

  function formatTokenAmount(rawBigInt, decimals = state.decimals, maxFrac = 4) {
    if (rawBigInt === null || rawBigInt === undefined) return "—";
    const formatted = window.ethers.formatUnits(rawBigInt, decimals);
    const isNeg = formatted.startsWith("-");
    const absStr = isNeg ? formatted.slice(1) : formatted;
    const [intPart, fracPart = ""] = absStr.split(".");
    const intWithCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

    if (!fracPart || /^0+$/.test(fracPart)) {
      return `${isNeg ? "-" : ""}${intWithCommas}`;
    }
    const trimmed = fracPart.slice(0, maxFrac).replace(/0+$/, "");
    if (!trimmed) {
      return `${isNeg ? "-" : ""}${intWithCommas}`;
    }
    return `${isNeg ? "-" : ""}${intWithCommas}.${trimmed}`;
  }

  function formatTokenExact(rawBigInt, decimals = state.decimals) {
    if (rawBigInt === null || rawBigInt === undefined) return "—";
    const formatted = window.ethers.formatUnits(rawBigInt, decimals);
    const [intPart, fracPart = ""] = formatted.split(".");
    const intWithCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    const trimmed = fracPart.replace(/0+$/, "");
    return trimmed ? `${intWithCommas}.${trimmed}` : intWithCommas;
  }

  function formatEthFee(gasUsedBigInt, gasPriceBigInt) {
    if (!gasUsedBigInt || !gasPriceBigInt) return null;
    try {
      const feeWei = BigInt(gasUsedBigInt) * BigInt(gasPriceBigInt);
      const feeEth = window.ethers.formatEther(feeWei);
      const num = Number(feeEth);
      if (!Number.isFinite(num)) return `${feeEth} ETH`;
      if (num === 0) return "0 ETH";
      if (num < 0.000001) return "<0.000001 ETH";
      return `${num.toFixed(6).replace(/0+$/, "").replace(/\.$/, "")} ETH`;
    } catch {
      return null;
    }
  }

  function getMetaStorageKey() {
    if (!state.chainId || !state.contractAddress) return null;
    return `${META_STORAGE_PREFIX}${state.chainId}:${state.contractAddress.toLowerCase()}`;
  }

  function loadTxMetaMap() {
    const key = getMetaStorageKey();
    if (!key) return {};
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  function saveTxMetaEntry(txHash, metaObj) {
    const key = getMetaStorageKey();
    if (!key || !txHash) return;
    try {
      const current = loadTxMetaMap();
      current[txHash.toLowerCase()] = metaObj;
      localStorage.setItem(key, JSON.stringify(current));
    } catch {
      // Ignore storage quota / privacy mode failures
    }
  }

  function getTxExplorerUrl(hash) {
    const base = state.networkCfg?.blockExplorerUrl || "";
    if (!base || !hash) return "";
    return `${base.replace(/\/$/, "")}/tx/${hash}`;
  }

  function getAddressExplorerUrl(addr) {
    const base = state.networkCfg?.blockExplorerUrl || "";
    if (!base || !addr) return "";
    return `${base.replace(/\/$/, "")}/address/${addr}`;
  }

  function makeSvg(svgInner, size = 14) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = svgInner;
    return svg;
  }

  async function copyToClipboard(text, label = "Copied to clipboard") {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("info", label, truncateAddress(text));
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        showToast("info", label, text.length > 26 ? truncateAddress(text) : text);
      } catch {
        showToast("error", "Copy failed", "Please copy the value manually.");
      }
      document.body.removeChild(ta);
    }
  }

  // ==========================================================================
  // Theme Toggle (Crisp Light Default + Obsidian Dark)
  // ==========================================================================
  function initTheme() {
    let saved = "light";
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === "dark" || stored === "light") saved = stored;
    } catch {
      // default light
    }
    applyTheme(saved);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = $("themeToggleBtn");
    if (btn) {
      btn.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
      );
      btn.setAttribute(
        "title",
        theme === "dark" ? "Switch to Crisp Light Mode" : "Switch to Obsidian Dark Mode"
      );
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }

  function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(current === "dark" ? "light" : "dark");
  }

  // ==========================================================================
  // Toast Notifications
  // ==========================================================================
  function showToast(variant, title, message, options = {}) {
    const container = $("toastContainer");
    if (!container) return null;

    const toast = document.createElement("div");
    toast.className = `toast toast-${variant}`;

    const iconWrap = document.createElement("span");
    iconWrap.className = "toast-icon";
    if (variant === "pending") {
      const spinner = document.createElement("span");
      spinner.className = "btn-spinner";
      iconWrap.appendChild(spinner);
    } else if (variant === "confirmed") {
      iconWrap.appendChild(makeSvg('<polyline points="20 6 9 17 4 12"></polyline>', 14));
    } else if (variant === "error") {
      iconWrap.appendChild(
        makeSvg('<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>', 14)
      );
    } else {
      iconWrap.appendChild(
        makeSvg('<circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line>', 14)
      );
    }

    const body = document.createElement("div");
    body.className = "toast-body";

    const titleEl = document.createElement("div");
    titleEl.className = "toast-title";
    titleEl.textContent = title;
    body.appendChild(titleEl);

    if (message) {
      const msgEl = document.createElement("div");
      msgEl.className = "toast-msg";
      msgEl.textContent = message;
      body.appendChild(msgEl);
    }

    if (options.txHash) {
      const explorer = getTxExplorerUrl(options.txHash);
      if (explorer) {
        const link = document.createElement("a");
        link.className = "toast-link";
        link.href = explorer;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = `${truncateHash(options.txHash)} ↗`;
        body.appendChild(link);
      } else {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "toast-link";
        btn.style.background = "none";
        btn.style.border = "none";
        btn.style.padding = "0";
        btn.style.cursor = "pointer";
        btn.textContent = `${truncateHash(options.txHash)} (Copy)`;
        btn.addEventListener("click", () =>
          copyToClipboard(options.txHash, "Transaction hash copied")
        );
        body.appendChild(btn);
      }
    }

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "toast-close";
    closeBtn.setAttribute("aria-label", "Dismiss notification");
    closeBtn.appendChild(
      makeSvg('<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>', 14)
    );
    closeBtn.addEventListener("click", () => toast.remove());

    toast.appendChild(iconWrap);
    toast.appendChild(body);
    toast.appendChild(closeBtn);
    container.appendChild(toast);

    const ttl = options.persist ? 0 : variant === "error" ? 7500 : 5200;
    if (ttl > 0) {
      setTimeout(() => {
        if (toast.isConnected) toast.remove();
      }, ttl);
    }

    return toast;
  }

  // ==========================================================================
  // Validation Helpers
  // ==========================================================================
  function setFieldError(inputEl, errorEl, msg) {
    if (inputEl) inputEl.classList.toggle("invalid", Boolean(msg));
    if (errorEl) {
      errorEl.textContent = msg || "";
      setVisible(errorEl, Boolean(msg));
    }
  }

  function setFieldWarning(warnEl, msg) {
    if (!warnEl) return;
    warnEl.textContent = msg || "";
    setVisible(warnEl, Boolean(msg));
  }

  function validateAddress(rawValue, label = "Address", disallowZero = true) {
    const trimmed = String(rawValue || "").trim();
    if (!trimmed) {
      return { ok: false, error: `${label} is required.` };
    }
    if (!window.ethers || !window.ethers.isAddress(trimmed)) {
      return { ok: false, error: `Enter a valid Ethereum ${label.toLowerCase()} (0x…).` };
    }
    const checksummed = window.ethers.getAddress(trimmed);
    if (disallowZero && checksummed === ZERO_ADDRESS) {
      return { ok: false, error: `${label} cannot be the zero address.` };
    }
    return { ok: true, value: checksummed };
  }

  function validatePositiveAmount(rawValue, label = "Amount") {
    const trimmed = String(rawValue || "").trim();
    if (!trimmed) {
      return { ok: false, error: `${label} is required.` };
    }
    if (trimmed.startsWith("-")) {
      return { ok: false, error: `${label} must be greater than 0.` };
    }
    if (!/^\d+(\.\d+)?$/.test(trimmed)) {
      return { ok: false, error: `Enter a valid positive number for ${label.toLowerCase()}.` };
    }
    const [, frac = ""] = trimmed.split(".");
    if (frac.length > state.decimals) {
      return {
        ok: false,
        error: `${label} supports at most ${state.decimals} decimal places.`,
      };
    }
    try {
      const parsed = window.ethers.parseUnits(trimmed, state.decimals);
      if (parsed <= 0n) {
        return { ok: false, error: `${label} must be greater than 0.` };
      }
      return { ok: true, value: parsed, text: trimmed };
    } catch {
      return { ok: false, error: `Could not parse ${label.toLowerCase()}.` };
    }
  }

  function ensureReadyForWrite() {
    if (!state.ethersAvailable) {
      showToast("error", "ethers.js unavailable", "Reload once cdn.jsdelivr.net is reachable.");
      return false;
    }
    if (!state.hasMetaMask) {
      showToast("error", "MetaMask not detected", "Install MetaMask to sign transactions.");
      return false;
    }
    if (!state.account) {
      showToast("error", "Wallet not connected", "Click Connect MetaMask in the top bar first.");
      return false;
    }
    if (!state.networkCfg) {
      showToast(
        "error",
        "Unsupported network",
        "Switch MetaMask to Ethereum Sepolia (11155111) or Hardhat Local (31337)."
      );
      return false;
    }
    if (!state.contractDeployed || !state.writeContract) {
      showToast(
        "error",
        "Contract unavailable",
        "LibraryCreditToken is not deployed at the configured address on this network."
      );
      return false;
    }
    if (state.isTxPending) {
      showToast(
        "info",
        "Transaction in progress",
        "Wait for the active MetaMask transaction to finish before submitting another."
      );
      return false;
    }
    return true;
  }

  function ensureReadyForRead() {
    if (!state.ethersAvailable) return false;
    if (!state.networkCfg || !state.contractDeployed || !state.readContract) {
      return false;
    }
    return true;
  }

  function parseWeb3Error(err) {
    if (!err) {
      return { title: "Transaction failed", message: "An unknown error occurred." };
    }

    const code = err.code ?? err?.info?.error?.code ?? err?.error?.code;
    if (code === "ACTION_REJECTED" || code === 4001) {
      return {
        title: "MetaMask signature rejected",
        message: "You canceled the request in MetaMask. No tokens were moved.",
      };
    }

    // Attempt to decode OpenZeppelin custom errors using contract ABI
    const revertData =
      err.data || err?.info?.error?.data || err?.error?.data || err?.transaction?.data;
    if (
      state.readContract &&
      typeof revertData === "string" &&
      revertData.startsWith("0x") &&
      revertData.length >= 10
    ) {
      try {
        const parsed = state.readContract.interface.parseError(revertData);
        if (parsed) {
          if (parsed.name === "ERC20InsufficientBalance") {
            const [, bal, needed] = parsed.args;
            return {
              title: "Insufficient LCT balance",
              message: `Available balance is ${formatTokenExact(bal)} ${state.tokenSymbol}, but ${formatTokenExact(needed)} ${state.tokenSymbol} is required.`,
            };
          }
          if (parsed.name === "ERC20InsufficientAllowance") {
            const [, current, needed] = parsed.args;
            return {
              title: "Allowance exceeded",
              message: `Remaining allowance is ${formatTokenExact(current)} ${state.tokenSymbol}, but ${formatTokenExact(needed)} ${state.tokenSymbol} was requested.`,
            };
          }
          if (parsed.name === "ERC20InvalidReceiver") {
            return {
              title: "Invalid recipient",
              message: "Cannot send LCT tokens to the zero address.",
            };
          }
          if (parsed.name === "ERC20InvalidSpender") {
            return {
              title: "Invalid spender",
              message: "Cannot grant an allowance to the zero address.",
            };
          }
          if (parsed.name === "ERC20InvalidSender") {
            return {
              title: "Invalid sender",
              message: "Sender address cannot be the zero address.",
            };
          }
        }
      } catch {
        // fall through to text inspection
      }
    }

    const rawText = [err.shortMessage, err.reason, err.message, err?.info?.error?.message]
      .filter(Boolean)
      .join(" | ");

    if (/ERC20InsufficientAllowance/i.test(rawText)) {
      return {
        title: "Allowance exceeded",
        message: "The requested amount exceeds the remaining delegated allowance.",
      };
    }
    if (/ERC20InsufficientBalance/i.test(rawText)) {
      return {
        title: "Insufficient LCT balance",
        message: "The source wallet does not hold enough LCT for this transfer.",
      };
    }
    if (/insufficient funds/i.test(rawText) || code === "INSUFFICIENT_FUNDS") {
      return {
        title: "Insufficient ETH for gas",
        message: "Fund the connected wallet with test ETH to pay network gas fees.",
      };
    }
    if (code === "NETWORK_ERROR") {
      return {
        title: "Network changed or unreachable",
        message: "Confirm your RPC node is running and try again.",
      };
    }
    if (code === "BAD_DATA") {
      return {
        title: "Contract read failed",
        message: "Verify the contract address matches the active network.",
      };
    }
    if (/nonce/i.test(rawText)) {
      return {
        title: "Nonce mismatch",
        message: "If you restarted Hardhat Local, reset activity/nonce data in MetaMask (Settings > Developer tools > Delete activity and nonce data).",
      };
    }

    return {
      title: "Transaction failed",
      message: (err.shortMessage || err.reason || err.message || "Execution reverted.").slice(
        0,
        220
      ),
    };
  }

  // ==========================================================================
  // UI Locking for Pending Transactions
  // ==========================================================================
  function setPendingState(isPending, buttonId = null) {
    state.isTxPending = isPending;
    state.activeTxButtonId = isPending ? buttonId : null;

    const txButtons = document.querySelectorAll(".tx-submit-btn");
    txButtons.forEach((btn) => {
      btn.disabled = isPending;
      const spinner = btn.querySelector(".btn-spinner");
      if (spinner) {
        setVisible(spinner, isPending && btn.id === buttonId);
      }
    });
  }

  // ==========================================================================
  // Reading Rewards Catalog & Modal
  // ==========================================================================
  function renderReadingChallenges() {
    const grid = $("challengeGrid");
    const select = $("awardChallengeSelect");
    if (!grid || !select) return;

    grid.replaceChildren();
    select.replaceChildren();

    READING_CHALLENGES.forEach((challenge) => {
      const opt = document.createElement("option");
      opt.value = challenge.id;
      opt.textContent = `${challenge.title} — ${challenge.reward} LCT`;
      select.appendChild(opt);

      const card = document.createElement("button");
      card.type = "button";
      card.className = `challenge-card${
        challenge.id === state.selectedChallengeId ? " selected" : ""
      }`;
      card.dataset.challengeId = challenge.id;

      const top = document.createElement("div");
      top.className = "challenge-top";

      const iconWrap = document.createElement("span");
      iconWrap.className = `challenge-icon-wrap challenge-icon-${challenge.tone}`;
      iconWrap.appendChild(makeSvg(challenge.svgPath, 19));

      const badges = document.createElement("div");
      badges.className = "challenge-badges";

      const catPill = document.createElement("span");
      catPill.className = `pill-soft pill-${challenge.tone}`;
      catPill.textContent = challenge.category;

      const rewardPill = document.createElement("span");
      rewardPill.className = "challenge-reward-pill";
      rewardPill.textContent = `${challenge.reward} LCT`;

      badges.appendChild(catPill);
      badges.appendChild(rewardPill);
      top.appendChild(iconWrap);
      top.appendChild(badges);

      const title = document.createElement("div");
      title.className = "challenge-title";
      title.textContent = challenge.title;

      const desc = document.createElement("p");
      desc.className = "challenge-desc";
      desc.textContent = challenge.description;

      const foot = document.createElement("div");
      foot.className = "challenge-foot";

      const uiNote = document.createElement("span");
      uiNote.textContent = "Pre-fills award amount";

      const stateLabel = document.createElement("span");
      stateLabel.className = "challenge-select-state";
      stateLabel.textContent =
        challenge.id === state.selectedChallengeId ? "Selected ✓" : "Click to select →";

      foot.appendChild(uiNote);
      foot.appendChild(stateLabel);

      card.appendChild(top);
      card.appendChild(title);
      card.appendChild(desc);
      card.appendChild(foot);

      card.addEventListener("click", () => selectChallenge(challenge.id, true));
      grid.appendChild(card);
    });

    select.value = state.selectedChallengeId;
    const current = getSelectedChallenge();
    if (current && !$("awardAmountInput").value) {
      $("awardAmountInput").value = current.reward;
    }
  }

  function getSelectedChallenge() {
    return (
      READING_CHALLENGES.find((c) => c.id === state.selectedChallengeId) ||
      READING_CHALLENGES[0]
    );
  }

  function selectChallenge(challengeId, populateAmount = true) {
    state.selectedChallengeId = challengeId;
    const selected = getSelectedChallenge();
    $("awardChallengeSelect").value = selected.id;
    if (populateAmount) {
      $("awardAmountInput").value = selected.reward;
      setFieldError($("awardAmountInput"), $("awardAmountError"), "");
    }
    document.querySelectorAll(".challenge-card").forEach((card) => {
      const isSelected = card.dataset.challengeId === selected.id;
      card.classList.toggle("selected", isSelected);
      const label = card.querySelector(".challenge-select-state");
      if (label) {
        label.textContent = isSelected ? "Selected ✓" : "Click to select →";
      }
    });
  }

  function openAwardModal(preview) {
    state.pendingAwardPreview = preview;
    $("modalChallengeLabel").textContent = `${preview.challenge.title} (${preview.challenge.category})`;
    $("modalAwardAmount").textContent = `${preview.amountText} ${state.tokenSymbol}`;
    $("modalRecipientAddr").textContent = preview.recipient;
    $("modalSenderAddr").textContent = state.account || "—";
    $("modalNetworkLabel").textContent = state.networkCfg
      ? `${state.networkCfg.name} (${state.chainId})`
      : "Unknown";
    setVisible($("awardModalBackdrop"), true);
    $("modalCancelBtn").focus();
  }

  function closeAwardModal() {
    if (state.isTxPending && state.activeTxButtonId === "modalConfirmBtn") return;
    state.pendingAwardPreview = null;
    setVisible($("awardModalBackdrop"), false);
  }

  // ==========================================================================
  // Tabs
  // ==========================================================================
  function switchTab(tabKey) {
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      const active = btn.dataset.tab === tabKey;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      const active = panel.id === `tab-${tabKey}`;
      panel.classList.toggle("active", active);
      panel.hidden = !active;
    });
  }

  // ==========================================================================
  // Provider, Network & Contract Sync
  // ==========================================================================
  function updateBanners() {
    setVisible($("bannerEthersMissing"), !state.ethersAvailable);
    setVisible($("bannerNoMetaMask"), state.ethersAvailable && !state.hasMetaMask);

    const wrongNet =
      state.ethersAvailable &&
      state.hasMetaMask &&
      state.chainId !== null &&
      !state.networkCfg;
    setVisible($("bannerWrongNetwork"), wrongNet);
    if (wrongNet) {
      $("wrongNetworkTitle").textContent = `Unsupported network detected (Chain ID ${state.chainId}).`;
    }

    const showContractIssue =
      state.ethersAvailable &&
      state.hasMetaMask &&
      state.networkCfg &&
      !state.contractDeployed;
    setVisible($("bannerContractIssue"), showContractIssue);
    if (showContractIssue) {
      if (!state.contractAddress) {
        $("contractIssueTitle").textContent = `No contract configured for ${state.networkCfg.name} (${state.chainId}).`;
        $("contractIssueDetail").textContent =
          state.chainId === 31337
            ? "Start Hardhat (npx hardhat node) and deploy (npm run deploy:local) to auto-update frontend/config/contract-config.js."
            : "Deploy to this network (npm run deploy:sepolia) or update frontend/config/contract-config.js via npm run export-config.";
      } else {
        $("contractIssueTitle").textContent = `No bytecode found at ${truncateAddress(state.contractAddress)} on ${state.networkCfg.name}.`;
        $("contractIssueDetail").textContent =
          "The configured address looks stale (for example after restarting Hardhat Local). Re-run npm run deploy:local and reload this page.";
      }
    }
  }

  function updateHeaderAndKpis() {
    // Network pill
    const pill = $("networkPill");
    const pillLabel = $("networkPillLabel");
    pill.className = "network-pill";

    if (!state.hasMetaMask || state.chainId === null) {
      pill.classList.add("network-neutral");
      pillLabel.textContent = state.hasMetaMask ? "Connect Wallet" : "No MetaMask";
      setVisible($("headerSwitchBtn"), false);
    } else if (!state.networkCfg) {
      pill.classList.add("network-error");
      pillLabel.textContent = `Wrong Network · ${state.chainId}`;
      setVisible($("headerSwitchBtn"), true);
    } else if (!state.contractDeployed) {
      pill.classList.add("network-warn");
      pillLabel.textContent = `${state.networkCfg.name} · ${state.chainId}`;
      setVisible($("headerSwitchBtn"), false);
    } else {
      pill.classList.add("network-ok");
      pillLabel.textContent = `${state.networkCfg.name} · ${state.chainId}`;
      setVisible($("headerSwitchBtn"), false);
    }

    // Wallet button group
    const connected = Boolean(state.account);
    setVisible($("walletDisconnectedGroup"), !connected);
    setVisible($("walletConnectedGroup"), connected);
    if (connected) {
      $("connectedAddressShort").textContent = truncateAddress(state.account);
    }

    // KPI 1: Token Info
    $("kpiTokenInfo").textContent = `${state.tokenName} · ${state.tokenSymbol}`;
    $("kpiTokenMeta").textContent = `${state.decimals} decimals · Standard ERC-20`;

    // KPI 2: Fixed Total Supply
    $("kpiTotalSupply").textContent =
      state.totalSupplyRaw !== null
        ? `${formatTokenAmount(state.totalSupplyRaw, state.decimals, 0)} ${state.tokenSymbol}`
        : "— LCT";

    // KPI 3: Connected Balance
    if (!connected) {
      $("kpiConnectedBalance").textContent = "— LCT";
      $("kpiConnectedMeta").textContent = "Connect MetaMask to read balance";
      $("awardBalanceHint").textContent = "Available: — LCT";
      $("sendBalanceHint").textContent = "Available: — LCT";
    } else if (!state.contractDeployed || state.connectedBalanceRaw === null) {
      $("kpiConnectedBalance").textContent = "— LCT";
      $("kpiConnectedMeta").textContent = "Contract not deployed on active network";
      $("awardBalanceHint").textContent = "Available: — LCT";
      $("sendBalanceHint").textContent = "Available: — LCT";
    } else {
      const displayBal = `${formatTokenAmount(state.connectedBalanceRaw)} ${state.tokenSymbol}`;
      $("kpiConnectedBalance").textContent = displayBal;
      $("kpiConnectedMeta").textContent = `Live balance for ${truncateAddress(state.account)}`;
      $("awardBalanceHint").textContent = `Available: ${formatTokenExact(state.connectedBalanceRaw)} ${state.tokenSymbol}`;
      $("sendBalanceHint").textContent = `Available: ${formatTokenExact(state.connectedBalanceRaw)} ${state.tokenSymbol}`;
    }

    // KPI 4: Active Contract
    if (state.contractAddress) {
      $("kpiContractAddress").textContent = truncateAddress(state.contractAddress);
      $("kpiContractAddress").title = state.contractAddress;
      setVisible($("copyContractBtn"), true);
    } else {
      $("kpiContractAddress").textContent = "Not configured";
      $("kpiContractAddress").title = "";
      setVisible($("copyContractBtn"), false);
    }

    if (state.networkCfg) {
      $("kpiContractNetworkText").textContent = state.contractDeployed
        ? `${state.networkCfg.name} · Verified bytecode`
        : `${state.networkCfg.name} · Undeployed`;
      const explorerAddr = getAddressExplorerUrl(state.contractAddress);
      const link = $("kpiContractExplorerLink");
      if (explorerAddr && state.contractAddress) {
        link.href = explorerAddr;
        setVisible(link, true);
      } else {
        setVisible(link, false);
      }
    } else {
      $("kpiContractNetworkText").textContent = "Select Sepolia or Hardhat Local";
      setVisible($("kpiContractExplorerLink"), false);
    }
  }

  async function syncProviderState(requestAccounts = false) {
    if (!state.ethersAvailable || !window.ethereum) {
      state.hasMetaMask = Boolean(window.ethereum);
      updateBanners();
      updateHeaderAndKpis();
      renderLedger();
      return;
    }

    state.hasMetaMask = true;
    bindEthereumListeners();

    try {
      state.provider = new window.ethers.BrowserProvider(window.ethereum);

      let accounts = [];
      if (requestAccounts) {
        try {
          localStorage.removeItem(DISCONNECT_FLAG_KEY);
        } catch {
          // ignore
        }
        accounts = await state.provider.send("eth_requestAccounts", []);
      } else {
        const wasDisconnected = (() => {
          try {
            return localStorage.getItem(DISCONNECT_FLAG_KEY) === "1";
          } catch {
            return false;
          }
        })();
        if (!wasDisconnected) {
          accounts = await state.provider.send("eth_accounts", []);
        }
      }

      const rawChainId = await state.provider.send("eth_chainId", []);
      state.chainId = parseInt(rawChainId, 16);
      state.networkCfg = config.networks?.[String(state.chainId)] || null;
      state.contractAddress = state.networkCfg?.contractAddress || "";

      if (accounts && accounts.length > 0 && window.ethers.isAddress(accounts[0])) {
        state.account = window.ethers.getAddress(accounts[0]);
        state.signer = await state.provider.getSigner(state.account);
      } else {
        state.account = null;
        state.signer = null;
        state.connectedBalanceRaw = null;
      }

      // Reset contract handles before verifying bytecode
      state.contractDeployed = false;
      state.readContract = null;
      state.writeContract = null;
      state.totalSupplyRaw = null;
      state.connectedBalanceRaw = null;

      if (
        state.networkCfg &&
        state.contractAddress &&
        window.ethers.isAddress(state.contractAddress) &&
        Array.isArray(config.abi) &&
        config.abi.length > 0
      ) {
        const code = await state.provider.getCode(state.contractAddress);
        if (code && code !== "0x") {
          state.contractDeployed = true;
          state.readContract = new window.ethers.Contract(
            state.contractAddress,
            config.abi,
            state.provider
          );
          if (state.signer) {
            state.writeContract = new window.ethers.Contract(
              state.contractAddress,
              config.abi,
              state.signer
            );
          }
          await refreshOnChainData({ includeLedger: true });
        } else {
          state.onChainEntries = [];
        }
      } else {
        state.onChainEntries = [];
      }
    } catch (err) {
      const parsed = parseWeb3Error(err);
      if (requestAccounts) {
        showToast("error", parsed.title, parsed.message);
      }
    } finally {
      updateBanners();
      updateHeaderAndKpis();
      renderLedger();
      refreshInlineAllowanceHints();
    }
  }

  async function refreshOnChainData({ includeLedger = false } = {}) {
    if (!ensureReadyForRead()) return;

    try {
      const calls = [
        state.readContract.name(),
        state.readContract.symbol(),
        state.readContract.decimals(),
        state.readContract.totalSupply(),
      ];
      if (state.account) {
        calls.push(state.readContract.balanceOf(state.account));
      }
      const results = await Promise.all(calls);
      state.tokenName = results[0];
      state.tokenSymbol = results[1];
      state.decimals = Number(results[2]);
      state.totalSupplyRaw = results[3];
      state.connectedBalanceRaw = state.account ? results[4] : null;
    } catch (err) {
      const parsed = parseWeb3Error(err);
      showToast("error", parsed.title, parsed.message);
    }

    updateHeaderAndKpis();
    await refreshInlineAllowanceHints();

    if (includeLedger) {
      await loadOnChainLedger();
    }
  }

  async function switchNetwork(targetChainId) {
    if (!window.ethereum) {
      showToast("error", "MetaMask not detected", "Install MetaMask first.");
      return;
    }
    const targetCfg = config.networks?.[String(targetChainId)];
    if (!targetCfg) return;

    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: targetCfg.chainIdHex }],
      });
    } catch (switchErr) {
      const code = switchErr?.code ?? switchErr?.data?.originalError?.code;
      if (code === 4902) {
        try {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: targetCfg.chainIdHex,
                chainName: targetCfg.name,
                rpcUrls: targetCfg.rpcUrls,
                nativeCurrency: targetCfg.nativeCurrency,
                ...(targetCfg.blockExplorerUrl
                  ? { blockExplorerUrls: [targetCfg.blockExplorerUrl] }
                  : {}),
              },
            ],
          });
        } catch (addErr) {
          const parsed = parseWeb3Error(addErr);
          showToast("error", "Could not add network", parsed.message);
        }
      } else {
        const parsed = parseWeb3Error(switchErr);
        showToast("error", "Network switch canceled", parsed.message);
      }
    }
  }

  function disconnectWalletView() {
    state.account = null;
    state.signer = null;
    state.writeContract = null;
    state.connectedBalanceRaw = null;
    state.sessionEntries = [];
    try {
      localStorage.setItem(DISCONNECT_FLAG_KEY, "1");
    } catch {
      // ignore
    }
    updateHeaderAndKpis();
    refreshInlineAllowanceHints();
    renderLedger();
    showToast(
      "info",
      "Wallet disconnected",
      "Session cleared. You can revoke site permissions anytime in MetaMask Connected Sites."
    );
  }

  function bindEthereumListeners() {
    if (state.listenersBound || !window.ethereum?.on) return;
    state.listenersBound = true;

    window.ethereum.on("accountsChanged", async (accounts) => {
      if (!accounts || accounts.length === 0) {
        state.account = null;
        state.signer = null;
        state.writeContract = null;
        state.connectedBalanceRaw = null;
        updateHeaderAndKpis();
        refreshInlineAllowanceHints();
        renderLedger();
        showToast("info", "Account disconnected", "No account is currently shared by MetaMask.");
        return;
      }
      try {
        localStorage.removeItem(DISCONNECT_FLAG_KEY);
      } catch {
        // ignore
      }
      state.account = window.ethers.getAddress(accounts[0]);
      if (state.provider) {
        state.signer = await state.provider.getSigner(state.account);
        if (state.contractDeployed && state.contractAddress) {
          state.writeContract = new window.ethers.Contract(
            state.contractAddress,
            config.abi,
            state.signer
          );
        }
      }
      await refreshOnChainData({ includeLedger: false });
      renderLedger();
      showToast("info", "Account switched", truncateAddress(state.account));
    });

    window.ethereum.on("chainChanged", async () => {
      state.receiptCache.clear();
      await syncProviderState(false);
      if (state.networkCfg) {
        showToast("info", "Network switched", `${state.networkCfg.name} (${state.chainId})`);
      }
    });
  }

  // ==========================================================================
  // Inline Live Allowance Helpers
  // ==========================================================================
  async function refreshInlineAllowanceHints() {
    // 1. Grant/Revoke card: You -> Assistant
    const spenderRaw = $("approveSpenderInput").value.trim();
    if (
      ensureReadyForRead() &&
      state.account &&
      window.ethers.isAddress(spenderRaw) &&
      window.ethers.getAddress(spenderRaw) !== ZERO_ADDRESS
    ) {
      try {
        const val = await state.readContract.allowance(state.account, spenderRaw);
        $("approveCurrentAllowance").textContent = `${formatTokenExact(val)} ${state.tokenSymbol}`;
      } catch {
        $("approveCurrentAllowance").textContent = "— LCT";
      }
    } else {
      $("approveCurrentAllowance").textContent = "— LCT";
    }

    // 2. Delegated transfer card: Owner -> Connected Wallet & Owner Balance
    const ownerRaw = $("delegatedOwnerInput").value.trim();
    if (
      ensureReadyForRead() &&
      window.ethers.isAddress(ownerRaw) &&
      window.ethers.getAddress(ownerRaw) !== ZERO_ADDRESS
    ) {
      try {
        const ownerAddr = window.ethers.getAddress(ownerRaw);
        const [ownerBal, remAllowance] = await Promise.all([
          state.readContract.balanceOf(ownerAddr),
          state.account
            ? state.readContract.allowance(ownerAddr, state.account)
            : Promise.resolve(null),
        ]);
        $("delegatedOwnerBalance").textContent = `${formatTokenExact(ownerBal)} ${state.tokenSymbol}`;
        $("delegatedLiveAllowance").textContent =
          remAllowance !== null
            ? `${formatTokenExact(remAllowance)} ${state.tokenSymbol}`
            : "Connect wallet";
      } catch {
        $("delegatedOwnerBalance").textContent = "— LCT";
        $("delegatedLiveAllowance").textContent = "— LCT";
      }
    } else {
      $("delegatedOwnerBalance").textContent = "— LCT";
      $("delegatedLiveAllowance").textContent = "— LCT";
    }

    updateSendAmountWarning();
    updateDelegatedAmountWarning();
  }

  function updateSendAmountWarning() {
    const raw = $("sendAmountInput").value.trim();
    if (
      state.connectedBalanceRaw === null ||
      !raw ||
      !/^\d+(\.\d+)?$/.test(raw)
    ) {
      setFieldWarning($("sendAmountWarning"), "");
      return;
    }
    try {
      const parsed = window.ethers.parseUnits(raw, state.decimals);
      if (parsed > state.connectedBalanceRaw) {
        setFieldWarning(
          $("sendAmountWarning"),
          `Exceeds your current balance (${formatTokenExact(state.connectedBalanceRaw)} ${state.tokenSymbol}). Submitting will revert on-chain.`
        );
      } else {
        setFieldWarning($("sendAmountWarning"), "");
      }
    } catch {
      setFieldWarning($("sendAmountWarning"), "");
    }
  }

  function updateDelegatedAmountWarning() {
    const rawAmt = $("delegatedAmountInput").value.trim();
    const allowanceText = $("delegatedLiveAllowance").textContent || "";
    if (!rawAmt || !/^\d+(\.\d+)?$/.test(rawAmt) || allowanceText === "— LCT" || allowanceText === "Connect wallet") {
      setFieldWarning($("delegatedAmountWarning"), "");
      return;
    }
    const cleanNum = allowanceText.split(" ")[0].replace(/,/g, "");
    if (!/^\d+(\.\d+)?$/.test(cleanNum)) {
      setFieldWarning($("delegatedAmountWarning"), "");
      return;
    }
    try {
      const req = window.ethers.parseUnits(rawAmt, state.decimals);
      const avail = window.ethers.parseUnits(cleanNum, state.decimals);
      if (req > avail) {
        setFieldWarning(
          $("delegatedAmountWarning"),
          `Exceeds remaining allowance (${formatTokenExact(avail)} ${state.tokenSymbol}). Submitting will revert with ERC20InsufficientAllowance.`
        );
      } else {
        setFieldWarning($("delegatedAmountWarning"), "");
      }
    } catch {
      setFieldWarning($("delegatedAmountWarning"), "");
    }
  }

  // ==========================================================================
  // Transaction Execution Lifecycle
  // ==========================================================================
  async function executeContractTx({
    buttonId,
    txType,
    uiLabel = "",
    uiCategory = "",
    from,
    to,
    amountRaw,
    submitFn,
    pendingTitle,
    successTitle,
    onSuccess,
  }) {
    if (!ensureReadyForWrite()) return;

    const attemptId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const amountFormatted = formatTokenExact(amountRaw);
    setPendingState(true, buttonId);

    const pendingToast = showToast(
      "pending",
      pendingTitle,
      "Confirm this transaction inside MetaMask…",
      { persist: true }
    );

    let txHash = "";
    const sessionEntry = {
      id: attemptId,
      type: txType,
      uiLabel,
      from,
      to,
      amountRaw,
      amountText: amountFormatted,
      status: "Pending",
      txHash: "",
      blockNumber: null,
      gasUsed: null,
      gasFee: null,
      errorMessage: "",
      timestamp: Date.now(),
    };
    state.sessionEntries.unshift(sessionEntry);
    renderLedger();

    try {
      const tx = await submitFn();
      txHash = tx.hash;
      sessionEntry.txHash = txHash;

      if (txType === "Reward" && uiLabel) {
        saveTxMetaEntry(txHash, {
          type: "Reward",
          label: uiLabel,
          category: uiCategory || "Reading",
        });
      } else if (txType === "Delegated") {
        saveTxMetaEntry(txHash, { type: "Delegated" });
      }

      if (pendingToast) {
        const msgEl = pendingToast.querySelector(".toast-msg");
        if (msgEl) {
          msgEl.textContent = `Transaction broadcast (${truncateHash(txHash)}). Waiting for confirmation…`;
        }
      }
      renderLedger();

      const receipt = await tx.wait();
      sessionEntry.status = "Confirmed";
      sessionEntry.blockNumber = receipt.blockNumber;
      sessionEntry.gasUsed = receipt.gasUsed ? receipt.gasUsed.toString() : null;
      sessionEntry.gasFee = formatEthFee(
        receipt.gasUsed,
        receipt.gasPrice ?? tx.gasPrice
      );

      if (receipt.hash) {
        state.receiptCache.set(`${state.chainId}:${receipt.hash.toLowerCase()}`, {
          gasUsed: sessionEntry.gasUsed,
          gasFee: sessionEntry.gasFee,
          isTransferFrom: txType === "Delegated",
        });
      }

      if (pendingToast && pendingToast.isConnected) pendingToast.remove();

      showToast("confirmed", successTitle, `${amountFormatted} ${state.tokenSymbol} confirmed on-chain.`, {
        txHash: receipt.hash || txHash,
      });

      if (typeof onSuccess === "function") onSuccess(receipt);

      await refreshOnChainData({ includeLedger: true });
      // Remove confirmed session duplicate once on-chain ledger contains it
      if (state.onChainEntries.some((e) => e.txHash?.toLowerCase() === txHash.toLowerCase())) {
        state.sessionEntries = state.sessionEntries.filter((e) => e.id !== attemptId);
      }
      renderLedger();
    } catch (err) {
      if (pendingToast && pendingToast.isConnected) pendingToast.remove();
      const parsed = parseWeb3Error(err);
      sessionEntry.status = "Rejected";
      sessionEntry.errorMessage = parsed.message;
      showToast("error", parsed.title, parsed.message, txHash ? { txHash } : {});
      renderLedger();
    } finally {
      setPendingState(false, null);
    }
  }

  // ==========================================================================
  // On-Chain Transaction Ledger
  // ==========================================================================
  async function queryLogsSafely(filter) {
    const latest = await state.provider.getBlockNumber();
    const configuredStart = Number.isInteger(state.networkCfg?.deployedBlock)
      ? Math.max(0, state.networkCfg.deployedBlock)
      : state.chainId === 31337
      ? 0
      : Math.max(0, latest - 45000);

    try {
      return await state.readContract.queryFilter(filter, configuredStart, latest);
    } catch {
      // Fallback to chunked scan for public RPCs with range caps
      const chunkSize = 8000;
      const start = Math.max(configuredStart, latest - 40000);
      const allLogs = [];
      for (let from = start; from <= latest; from += chunkSize) {
        const to = Math.min(latest, from + chunkSize - 1);
        try {
          const part = await state.readContract.queryFilter(filter, from, to);
          allLogs.push(...part);
        } catch {
          break;
        }
      }
      return allLogs;
    }
  }

  async function loadOnChainLedger() {
    if (!ensureReadyForRead() || state.isLoadingLedger) return;
    state.isLoadingLedger = true;

    try {
      const [transferLogs, approvalLogs] = await Promise.all([
        queryLogsSafely(state.readContract.filters.Transfer()),
        queryLogsSafely(state.readContract.filters.Approval()),
      ]);

      const metaMap = loadTxMetaMap();
      const entries = [];

      transferLogs.forEach((log) => {
        const from = log.args[0];
        const to = log.args[1];
        const value = log.args[2];
        const txHash = log.transactionHash;
        const savedMeta = metaMap[txHash.toLowerCase()];

        let type = "Transfer";
        let uiLabel = "";
        if (from === ZERO_ADDRESS) {
          type = "Transfer";
          uiLabel = "Genesis Mint (Initial Supply)";
        } else if (savedMeta?.type === "Reward") {
          type = "Reward";
          uiLabel = savedMeta.label || "Reading Reward";
        } else if (savedMeta?.type === "Delegated") {
          type = "Delegated";
        }

        const cached = state.receiptCache.get(`${state.chainId}:${txHash.toLowerCase()}`);
        if (type === "Transfer" && from !== ZERO_ADDRESS && cached?.isTransferFrom) {
          type = "Delegated";
        }

        entries.push({
          id: `log-${txHash}-${log.index}`,
          type,
          uiLabel,
          from,
          to,
          amountRaw: value,
          amountText: formatTokenExact(value),
          status: "Confirmed",
          txHash,
          blockNumber: log.blockNumber,
          logIndex: log.index ?? 0,
          gasUsed: cached?.gasUsed ?? null,
          gasFee: cached?.gasFee ?? null,
          isGenesis: from === ZERO_ADDRESS,
        });
      });

      approvalLogs.forEach((log) => {
        const owner = log.args[0];
        const spender = log.args[1];
        const value = log.args[2];
        const txHash = log.transactionHash;
        const type = value === 0n ? "Revoke" : "Approval";
        const cached = state.receiptCache.get(`${state.chainId}:${txHash.toLowerCase()}`);

        entries.push({
          id: `log-${txHash}-${log.index}`,
          type,
          uiLabel: value === 0n ? "Allowance Revoked" : "Spending Allowance",
          from: owner,
          to: spender,
          amountRaw: value,
          amountText: formatTokenExact(value),
          status: "Confirmed",
          txHash,
          blockNumber: log.blockNumber,
          logIndex: log.index ?? 0,
          gasUsed: cached?.gasUsed ?? null,
          gasFee: cached?.gasFee ?? null,
        });
      });

      entries.sort((a, b) => {
        if (b.blockNumber !== a.blockNumber) return b.blockNumber - a.blockNumber;
        return (b.logIndex || 0) - (a.logIndex || 0);
      });

      state.onChainEntries = entries;
      renderLedger();

      // Enrich missing receipt gas + transferFrom selector in background (limit to 40 newest)
      const toFetch = entries.filter(
        (e) => !state.receiptCache.has(`${state.chainId}:${e.txHash.toLowerCase()}`)
      );
      const uniqueHashes = [...new Set(toFetch.map((e) => e.txHash))].slice(0, 40);
      if (uniqueHashes.length > 0 && state.provider) {
        let updated = false;
        await Promise.all(
          uniqueHashes.map(async (hash) => {
            try {
              const [receipt, tx] = await Promise.all([
                state.provider.getTransactionReceipt(hash),
                state.provider.getTransaction(hash),
              ]);
              const isTransferFrom =
                Boolean(tx?.data) &&
                tx.data.slice(0, 10).toLowerCase() === TRANSFER_FROM_SELECTOR;
              const gasUsed = receipt?.gasUsed ? receipt.gasUsed.toString() : null;
              const gasFee = formatEthFee(
                receipt?.gasUsed,
                receipt?.gasPrice ?? tx?.gasPrice
              );
              state.receiptCache.set(`${state.chainId}:${hash.toLowerCase()}`, {
                gasUsed,
                gasFee,
                isTransferFrom,
              });
              updated = true;
            } catch {
              // ignore individual enrichment errors
            }
          })
        );

        if (updated) {
          state.onChainEntries.forEach((e) => {
            const cached = state.receiptCache.get(
              `${state.chainId}:${e.txHash.toLowerCase()}`
            );
            if (!cached) return;
            e.gasUsed = cached.gasUsed;
            e.gasFee = cached.gasFee;
            if (
              e.type === "Transfer" &&
              !e.isGenesis &&
              cached.isTransferFrom
            ) {
              e.type = "Delegated";
            }
          });
          renderLedger();
        }
      }
    } catch (err) {
      const parsed = parseWeb3Error(err);
      showToast("error", "Could not load event logs", parsed.message);
    } finally {
      state.isLoadingLedger = false;
    }
  }

  function getMergedLedgerEntries() {
    const onChainHashes = new Set(
      state.onChainEntries.map((e) => e.txHash.toLowerCase())
    );
    const activeSession = state.sessionEntries.filter((s) => {
      if (s.status === "Confirmed" && s.txHash && onChainHashes.has(s.txHash.toLowerCase())) {
        return false;
      }
      return true;
    });
    return [...activeSession, ...state.onChainEntries];
  }

  function getFilteredLedgerEntries(allEntries) {
    const query = state.ledgerSearch.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (state.ledgerFilter === "Rejected") {
        if (entry.status !== "Rejected") return false;
      } else if (state.ledgerFilter !== "All") {
        if (entry.type !== state.ledgerFilter) return false;
      }

      if (!query) return true;
      const haystack = [
        entry.type,
        entry.uiLabel,
        entry.from,
        entry.to,
        entry.txHash,
        entry.status,
        entry.errorMessage,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }

  function createAddressCell(addr) {
    const wrap = document.createElement("span");
    wrap.className = "addr-cell mono";

    if (addr === ZERO_ADDRESS) {
      wrap.textContent = "0x0000…0000 (Mint)";
      wrap.style.color = "var(--text-muted)";
      return wrap;
    }

    const txt = document.createElement("span");
    txt.textContent = truncateAddress(addr);
    txt.title = addr;
    wrap.appendChild(txt);

    if (state.account && addr.toLowerCase() === state.account.toLowerCase()) {
      const you = document.createElement("span");
      you.className = "you-tag";
      you.textContent = "You";
      wrap.appendChild(you);
    }

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "chip-icon-btn";
    copyBtn.title = "Copy address";
    copyBtn.setAttribute("aria-label", `Copy ${addr}`);
    copyBtn.appendChild(
      makeSvg(
        '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>',
        12
      )
    );
    copyBtn.addEventListener("click", () => copyToClipboard(addr, "Address copied"));
    wrap.appendChild(copyBtn);

    return wrap;
  }

  function renderLedger() {
    const tbody = $("ledgerTableBody");
    const emptyState = $("ledgerEmptyState");
    const countBadge = $("ledgerCountBadge");
    const footerMeta = $("ledgerFooterMeta");
    if (!tbody || !emptyState) return;

    const merged = getMergedLedgerEntries();
    const filtered = getFilteredLedgerEntries(merged);

    if (countBadge) countBadge.textContent = String(merged.length);
    if (footerMeta) {
      footerMeta.textContent = `Showing ${filtered.length} of ${merged.length} entries`;
    }

    tbody.replaceChildren();

    if (filtered.length === 0) {
      setVisible(emptyState, true);
      if (!state.contractDeployed) {
        $("ledgerEmptyTitle").textContent = "Connect to a deployed contract";
        $("ledgerEmptyDesc").textContent =
          "Once connected to Ethereum Sepolia or Hardhat Local with a deployed LibraryCreditToken, live events appear here.";
      } else if (merged.length === 0) {
        $("ledgerEmptyTitle").textContent = "No events recorded yet";
        $("ledgerEmptyDesc").textContent =
          "Send credits, award a reading challenge, or approve an allowance to populate the ledger.";
      } else {
        $("ledgerEmptyTitle").textContent = "No matching entries";
        $("ledgerEmptyDesc").textContent =
          "Clear your search query or switch the category filter pills.";
      }
      return;
    }

    setVisible(emptyState, false);

    filtered.forEach((entry) => {
      const tr = document.createElement("tr");

      // Type column
      const tdType = document.createElement("td");
      const typeWrap = document.createElement("div");
      typeWrap.className = "type-cell";

      const typeBadge = document.createElement("span");
      const typeKey = entry.isGenesis ? "genesis" : entry.type.toLowerCase();
      typeBadge.className = `badge-type type-${typeKey}`;
      typeBadge.textContent = entry.isGenesis ? "Genesis" : entry.type;
      typeWrap.appendChild(typeBadge);

      if (entry.uiLabel) {
        const sub = document.createElement("span");
        sub.className = "type-sublabel";
        sub.textContent = entry.uiLabel;
        typeWrap.appendChild(sub);
      } else if (entry.status === "Rejected" && entry.errorMessage) {
        const sub = document.createElement("span");
        sub.className = "type-sublabel";
        sub.style.color = "var(--rose-text)";
        sub.textContent = entry.errorMessage.slice(0, 48);
        sub.title = entry.errorMessage;
        typeWrap.appendChild(sub);
      }
      tdType.appendChild(typeWrap);

      // From
      const tdFrom = document.createElement("td");
      tdFrom.appendChild(createAddressCell(entry.from));

      // To / Spender
      const tdTo = document.createElement("td");
      tdTo.appendChild(createAddressCell(entry.to));

      // Amount
      const tdAmt = document.createElement("td");
      tdAmt.className = "num-col mono tabular";
      tdAmt.style.fontWeight = "600";
      tdAmt.textContent = entry.amountText;

      // Status
      const tdStatus = document.createElement("td");
      const statusBadge = document.createElement("span");
      statusBadge.className = `badge-status badge-${entry.status.toLowerCase()}`;
      statusBadge.textContent = entry.status;
      tdStatus.appendChild(statusBadge);

      // Tx Hash
      const tdHash = document.createElement("td");
      if (entry.txHash) {
        const explorer = getTxExplorerUrl(entry.txHash);
        if (explorer) {
          const link = document.createElement("a");
          link.className = "hash-link";
          link.href = explorer;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
          link.textContent = `${truncateHash(entry.txHash)} ↗`;
          link.title = entry.txHash;
          tdHash.appendChild(link);
        } else {
          const hashWrap = document.createElement("span");
          hashWrap.className = "addr-cell mono";
          const hTxt = document.createElement("span");
          hTxt.textContent = truncateHash(entry.txHash);
          hTxt.title = entry.txHash;
          hashWrap.appendChild(hTxt);

          const copyBtn = document.createElement("button");
          copyBtn.type = "button";
          copyBtn.className = "chip-icon-btn";
          copyBtn.title = "Copy transaction hash";
          copyBtn.appendChild(
            makeSvg(
              '<rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>',
              12
            )
          );
          copyBtn.addEventListener("click", () =>
            copyToClipboard(entry.txHash, "Tx hash copied")
          );
          hashWrap.appendChild(copyBtn);
          tdHash.appendChild(hashWrap);
        }
      } else {
        tdHash.textContent = "—";
        tdHash.style.color = "var(--text-muted)";
      }

      // Block #
      const tdBlock = document.createElement("td");
      tdBlock.className = "num-col mono tabular";
      tdBlock.textContent =
        entry.blockNumber !== null && entry.blockNumber !== undefined
          ? String(entry.blockNumber)
          : "—";

      // Gas Used / Fee
      const tdGas = document.createElement("td");
      tdGas.className = "num-col mono tabular";
      if (entry.gasUsed) {
        const gasStr = Number(entry.gasUsed).toLocaleString("en-US");
        tdGas.textContent = entry.gasFee ? `${gasStr} · ${entry.gasFee}` : gasStr;
        tdGas.style.fontSize = "12px";
      } else {
        tdGas.textContent = "—";
        tdGas.style.color = "var(--text-muted)";
      }

      tr.append(tdType, tdFrom, tdTo, tdAmt, tdStatus, tdHash, tdBlock, tdGas);
      tbody.appendChild(tr);
    });
  }

  // ==========================================================================
  // Event Binding
  // ==========================================================================
  function scheduleAllowanceRefresh() {
    if (state.refreshTimer) clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(() => {
      refreshInlineAllowanceHints();
    }, 280);
  }

  function bindUiEvents() {
    // Theme
    $("themeToggleBtn").addEventListener("click", toggleTheme);

    // Wallet connect / disconnect / network switching
    $("connectWalletBtn").addEventListener("click", () => syncProviderState(true));
    $("disconnectWalletBtn").addEventListener("click", disconnectWalletView);
    $("copyConnectedBtn").addEventListener("click", () =>
      copyToClipboard(state.account, "Wallet address copied")
    );
    $("copyContractBtn").addEventListener("click", () =>
      copyToClipboard(state.contractAddress, "Contract address copied")
    );

    $("headerSwitchBtn").addEventListener("click", () =>
      switchNetwork(config.defaultChainId || 31337)
    );
    $("networkPill").addEventListener("click", () => {
      if (!state.account) {
        syncProviderState(true);
      } else if (!state.networkCfg) {
        switchNetwork(config.defaultChainId || 31337);
      }
    });
    $("switchSepoliaBtn").addEventListener("click", () => switchNetwork(11155111));
    $("switchHardhatBtn").addEventListener("click", () => switchNetwork(31337));

    // Refresh buttons
    const triggerRefresh = async (iconEl) => {
      if (!ensureReadyForRead()) {
        await syncProviderState(false);
        return;
      }
      if (iconEl) iconEl.classList.add("spin");
      try {
        await refreshOnChainData({ includeLedger: true });
      } finally {
        if (iconEl) iconEl.classList.remove("spin");
      }
    };
    $("globalRefreshBtn").addEventListener("click", () =>
      triggerRefresh($("globalRefreshIcon"))
    );
    $("refreshBalanceBtn").addEventListener("click", () =>
      triggerRefresh($("refreshBalanceBtn").querySelector("svg"))
    );
    $("refreshLedgerBtn").addEventListener("click", () =>
      triggerRefresh($("refreshLedgerBtn").querySelector("svg"))
    );

    // Tabs
    document.querySelectorAll(".tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Tab 1: Reading Rewards
    $("awardChallengeSelect").addEventListener("change", (e) => {
      selectChallenge(e.target.value, true);
    });

    $("awardForm").addEventListener("submit", (e) => {
      e.preventDefault();
      if (!ensureReadyForWrite()) return;

      const recRes = validateAddress(
        $("awardRecipientInput").value,
        "Reader wallet address"
      );
      setFieldError(
        $("awardRecipientInput"),
        $("awardRecipientError"),
        recRes.ok ? "" : recRes.error
      );

      const amtRes = validatePositiveAmount(
        $("awardAmountInput").value,
        "Award amount"
      );
      setFieldError(
        $("awardAmountInput"),
        $("awardAmountError"),
        amtRes.ok ? "" : amtRes.error
      );

      if (!recRes.ok || !amtRes.ok) return;

      openAwardModal({
        challenge: getSelectedChallenge(),
        recipient: recRes.value,
        amountRaw: amtRes.value,
        amountText: amtRes.text,
      });
    });

    $("awardModalCloseBtn").addEventListener("click", closeAwardModal);
    $("modalCancelBtn").addEventListener("click", closeAwardModal);
    $("awardModalBackdrop").addEventListener("click", (e) => {
      if (e.target === $("awardModalBackdrop")) closeAwardModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !$("awardModalBackdrop").classList.contains("hidden")) {
        closeAwardModal();
      }
    });

    $("modalConfirmBtn").addEventListener("click", async () => {
      const preview = state.pendingAwardPreview;
      if (!preview) return;
      await executeContractTx({
        buttonId: "modalConfirmBtn",
        txType: "Reward",
        uiLabel: preview.challenge.title,
        uiCategory: preview.challenge.category,
        from: state.account,
        to: preview.recipient,
        amountRaw: preview.amountRaw,
        pendingTitle: `Awarding ${preview.challenge.title}`,
        successTitle: "Reading reward sent",
        submitFn: () =>
          state.writeContract.transfer(preview.recipient, preview.amountRaw),
        onSuccess: () => {
          $("awardRecipientInput").value = "";
          state.pendingAwardPreview = null;
          setVisible($("awardModalBackdrop"), false);
        },
      });
    });

    // Tab 2: Credit Balance — Send LCT
    document.querySelectorAll(".quick-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        if (state.connectedBalanceRaw === null) {
          showToast("info", "Connect wallet first", "Connect MetaMask to calculate your balance.");
          return;
        }
        const pct = BigInt(pill.dataset.pct);
        const amount = (state.connectedBalanceRaw * pct) / 100n;
        $("sendAmountInput").value = window.ethers.formatUnits(amount, state.decimals);
        setFieldError($("sendAmountInput"), $("sendAmountError"), "");
        updateSendAmountWarning();
      });
    });

    $("sendAmountInput").addEventListener("input", updateSendAmountWarning);

    $("sendForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!ensureReadyForWrite()) return;

      const recRes = validateAddress(
        $("sendRecipientInput").value,
        "Recipient address"
      );
      setFieldError(
        $("sendRecipientInput"),
        $("sendRecipientError"),
        recRes.ok ? "" : recRes.error
      );

      const amtRes = validatePositiveAmount($("sendAmountInput").value, "Amount");
      setFieldError(
        $("sendAmountInput"),
        $("sendAmountError"),
        amtRes.ok ? "" : amtRes.error
      );

      if (!recRes.ok || !amtRes.ok) return;

      await executeContractTx({
        buttonId: "sendSubmitBtn",
        txType: "Transfer",
        from: state.account,
        to: recRes.value,
        amountRaw: amtRes.value,
        pendingTitle: "Sending LCT",
        successTitle: "Transfer confirmed",
        submitFn: () => state.writeContract.transfer(recRes.value, amtRes.value),
        onSuccess: () => {
          $("sendAmountInput").value = "";
          updateSendAmountWarning();
        },
      });
    });

    // Tab 2: Balance Lookup
    $("fillMyLookupBtn").addEventListener("click", () => {
      if (!state.account) {
        showToast("info", "Wallet not connected", "Connect MetaMask first to fill your address.");
        return;
      }
      $("lookupAddressInput").value = state.account;
      setFieldError($("lookupAddressInput"), $("lookupAddressError"), "");
    });

    $("lookupForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!ensureReadyForRead()) {
        showToast("error", "Contract unavailable", "Connect to a deployed network first.");
        return;
      }
      const res = validateAddress(
        $("lookupAddressInput").value,
        "Address",
        false
      );
      setFieldError(
        $("lookupAddressInput"),
        $("lookupAddressError"),
        res.ok ? "" : res.error
      );
      if (!res.ok) return;

      try {
        const bal = await state.readContract.balanceOf(res.value);
        $("lookupResultAddress").textContent = res.value;
        $("lookupResultBalance").textContent = formatTokenAmount(bal, state.decimals, 6);
        $("lookupResultRaw").textContent = bal.toString();
        $("lookupResultRaw").title = bal.toString();

        if (state.totalSupplyRaw && state.totalSupplyRaw > 0n) {
          const bps = (bal * 10000n) / state.totalSupplyRaw;
          const pct = Number(bps) / 100;
          $("lookupResultShare").textContent = `${pct.toFixed(pct === 0 ? 0 : 2)}%`;
        } else {
          $("lookupResultShare").textContent = "—";
        }
        setVisible($("lookupResultBox"), true);
      } catch (err) {
        const parsed = parseWeb3Error(err);
        showToast("error", parsed.title, parsed.message);
      }
    });

    // Tab 3: Grant / Revoke Allowance
    $("approveSpenderInput").addEventListener("input", scheduleAllowanceRefresh);

    $("approveForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!ensureReadyForWrite()) return;

      const spRes = validateAddress(
        $("approveSpenderInput").value,
        "Assistant address"
      );
      setFieldError(
        $("approveSpenderInput"),
        $("approveSpenderError"),
        spRes.ok ? "" : spRes.error
      );

      const amtRes = validatePositiveAmount(
        $("approveAmountInput").value,
        "Allowance limit"
      );
      setFieldError(
        $("approveAmountInput"),
        $("approveAmountError"),
        amtRes.ok ? "" : amtRes.error
      );
      if (!spRes.ok || !amtRes.ok) return;

      await executeContractTx({
        buttonId: "approveSubmitBtn",
        txType: "Approval",
        uiLabel: "Spending Allowance",
        from: state.account,
        to: spRes.value,
        amountRaw: amtRes.value,
        pendingTitle: "Approving allowance",
        successTitle: "Allowance approved",
        submitFn: () => state.writeContract.approve(spRes.value, amtRes.value),
        onSuccess: () => refreshInlineAllowanceHints(),
      });
    });

    $("revokeAllowanceBtn").addEventListener("click", async () => {
      if (!ensureReadyForWrite()) return;

      const spRes = validateAddress(
        $("approveSpenderInput").value,
        "Assistant address"
      );
      setFieldError(
        $("approveSpenderInput"),
        $("approveSpenderError"),
        spRes.ok ? "" : spRes.error
      );
      if (!spRes.ok) return;

      setFieldError($("approveAmountInput"), $("approveAmountError"), "");

      await executeContractTx({
        buttonId: "revokeAllowanceBtn",
        txType: "Revoke",
        uiLabel: "Allowance Revoked",
        from: state.account,
        to: spRes.value,
        amountRaw: 0n,
        pendingTitle: "Revoking allowance",
        successTitle: "Allowance revoked",
        submitFn: () => state.writeContract.approve(spRes.value, 0n),
        onSuccess: () => {
          $("approveAmountInput").value = "";
          refreshInlineAllowanceHints();
        },
      });
    });

    // Tab 3: Allowance Inspector
    $("fillInspectOwnerBtn").addEventListener("click", () => {
      if (!state.account) {
        showToast("info", "Wallet not connected", "Connect MetaMask first.");
        return;
      }
      $("inspectOwnerInput").value = state.account;
      setFieldError($("inspectOwnerInput"), $("inspectOwnerError"), "");
    });
    $("fillInspectSpenderBtn").addEventListener("click", () => {
      if (!state.account) {
        showToast("info", "Wallet not connected", "Connect MetaMask first.");
        return;
      }
      $("inspectSpenderInput").value = state.account;
      setFieldError($("inspectSpenderInput"), $("inspectSpenderError"), "");
    });

    $("inspectAllowanceForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!ensureReadyForRead()) {
        showToast("error", "Contract unavailable", "Connect to a deployed network first.");
        return;
      }
      const ownerRes = validateAddress(
        $("inspectOwnerInput").value,
        "Owner address",
        false
      );
      setFieldError(
        $("inspectOwnerInput"),
        $("inspectOwnerError"),
        ownerRes.ok ? "" : ownerRes.error
      );
      const spenderRes = validateAddress(
        $("inspectSpenderInput").value,
        "Spender address",
        false
      );
      setFieldError(
        $("inspectSpenderInput"),
        $("inspectSpenderError"),
        spenderRes.ok ? "" : spenderRes.error
      );
      if (!ownerRes.ok || !spenderRes.ok) return;

      try {
        const val = await state.readContract.allowance(
          ownerRes.value,
          spenderRes.value
        );
        $("inspectAllowanceVal").textContent = formatTokenExact(val);
        $("inspectPairSummary").textContent = `${truncateAddress(ownerRes.value)} → ${truncateAddress(spenderRes.value)}`;
        const badge = $("inspectStatusBadge");
        if (val > 0n) {
          badge.textContent = "Active";
          badge.className = "badge-status badge-confirmed";
        } else {
          badge.textContent = "None (0)";
          badge.className = "badge-status badge-rejected";
        }
        setVisible($("inspectResultBox"), true);
      } catch (err) {
        const parsed = parseWeb3Error(err);
        showToast("error", parsed.title, parsed.message);
      }
    });

    // Tab 3: Delegated Transfer
    $("delegatedOwnerInput").addEventListener("input", scheduleAllowanceRefresh);
    $("delegatedAmountInput").addEventListener("input", updateDelegatedAmountWarning);

    $("delegatedForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!ensureReadyForWrite()) return;

      const ownerRes = validateAddress(
        $("delegatedOwnerInput").value,
        "Owner address"
      );
      setFieldError(
        $("delegatedOwnerInput"),
        $("delegatedOwnerError"),
        ownerRes.ok ? "" : ownerRes.error
      );

      const recRes = validateAddress(
        $("delegatedRecipientInput").value,
        "Recipient address"
      );
      setFieldError(
        $("delegatedRecipientInput"),
        $("delegatedRecipientError"),
        recRes.ok ? "" : recRes.error
      );

      const amtRes = validatePositiveAmount(
        $("delegatedAmountInput").value,
        "Delegated amount"
      );
      setFieldError(
        $("delegatedAmountInput"),
        $("delegatedAmountError"),
        amtRes.ok ? "" : amtRes.error
      );
      if (!ownerRes.ok || !recRes.ok || !amtRes.ok) return;

      await executeContractTx({
        buttonId: "delegatedSubmitBtn",
        txType: "Delegated",
        from: ownerRes.value,
        to: recRes.value,
        amountRaw: amtRes.value,
        pendingTitle: "Executing delegated transfer",
        successTitle: "Delegated transfer confirmed",
        submitFn: () =>
          state.writeContract.transferFrom(
            ownerRes.value,
            recRes.value,
            amtRes.value
          ),
        onSuccess: () => {
          $("delegatedAmountInput").value = "";
          updateDelegatedAmountWarning();
          refreshInlineAllowanceHints();
        },
      });
    });

    // Tab 4: Ledger Search & Filter Pills
    $("ledgerSearchInput").addEventListener("input", (e) => {
      state.ledgerSearch = e.target.value;
      renderLedger();
    });

    document.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        state.ledgerFilter = pill.dataset.filter;
        document.querySelectorAll(".filter-pill").forEach((p) => {
          p.classList.toggle("active", p === pill);
        });
        renderLedger();
      });
    });
  }

  // ==========================================================================
  // Boot
  // ==========================================================================
  function init() {
    initTheme();
    renderReadingChallenges();
    bindUiEvents();
    updateBanners();
    updateHeaderAndKpis();
    renderLedger();

    // Auto-sync wallet state if already authorized (never triggers popup on load)
    if (state.ethersAvailable && window.ethereum) {
      syncProviderState(false);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
