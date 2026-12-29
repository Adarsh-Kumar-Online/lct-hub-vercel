const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("LibraryCreditToken (LCT)", function () {
  const ONE_MILLION = ethers.parseUnits("1000000", 18);
  const tokens = (amount) => ethers.parseUnits(String(amount), 18);

  async function deployFixture() {
    const [walletA, walletB, walletC] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("LibraryCreditToken");
    const token = await Factory.deploy();
    await token.waitForDeployment();
    return { token, walletA, walletB, walletC };
  }

  it("1. Sets metadata (Library Credits, LCT, 18 decimals) and mints 1,000,000 LCT to deployer A", async function () {
    const { token, walletA, walletB, walletC } = await deployFixture();

    expect(await token.name()).to.equal("Library Credits");
    expect(await token.symbol()).to.equal("LCT");
    expect(await token.decimals()).to.equal(18n);
    expect(await token.INITIAL_SUPPLY()).to.equal(1_000_000n);
    expect(await token.totalSupply()).to.equal(ONE_MILLION);

    expect(await token.balanceOf(walletA.address)).to.equal(ONE_MILLION);
    expect(await token.balanceOf(walletB.address)).to.equal(0n);
    expect(await token.balanceOf(walletC.address)).to.equal(0n);
  });

  it("2. Standard transfer: A transfers 100 LCT to B -> A = 999,900, B = 100", async function () {
    const { token, walletA, walletB } = await deployFixture();

    await expect(token.connect(walletA).transfer(walletB.address, tokens(100)))
      .to.emit(token, "Transfer")
      .withArgs(walletA.address, walletB.address, tokens(100));

    expect(await token.balanceOf(walletA.address)).to.equal(tokens(999900));
    expect(await token.balanceOf(walletB.address)).to.equal(tokens(100));
    expect(await token.totalSupply()).to.equal(ONE_MILLION);
  });

  it("3. Approval: A grants B allowance of 50 LCT without changing balances", async function () {
    const { token, walletA, walletB } = await deployFixture();
    await token.connect(walletA).transfer(walletB.address, tokens(100));

    await expect(token.connect(walletA).approve(walletB.address, tokens(50)))
      .to.emit(token, "Approval")
      .withArgs(walletA.address, walletB.address, tokens(50));

    expect(await token.allowance(walletA.address, walletB.address)).to.equal(
      tokens(50)
    );
    expect(await token.balanceOf(walletA.address)).to.equal(tokens(999900));
    expect(await token.balanceOf(walletB.address)).to.equal(tokens(100));
  });

  it("4. Delegated transfer: B calls transferFrom(A, C, 30) -> A = 999,870, B = 100, C = 30, allowance = 20", async function () {
    const { token, walletA, walletB, walletC } = await deployFixture();
    await token.connect(walletA).transfer(walletB.address, tokens(100));
    await token.connect(walletA).approve(walletB.address, tokens(50));

    await expect(
      token
        .connect(walletB)
        .transferFrom(walletA.address, walletC.address, tokens(30))
    )
      .to.emit(token, "Transfer")
      .withArgs(walletA.address, walletC.address, tokens(30));

    expect(await token.balanceOf(walletA.address)).to.equal(tokens(999870));
    expect(await token.balanceOf(walletB.address)).to.equal(tokens(100));
    expect(await token.balanceOf(walletC.address)).to.equal(tokens(30));
    expect(await token.allowance(walletA.address, walletB.address)).to.equal(
      tokens(20)
    );
  });

  it("5. Exceeded allowance rejection: B attempts transferFrom(A, C, 21) -> reverts ERC20InsufficientAllowance", async function () {
    const { token, walletA, walletB, walletC } = await deployFixture();
    await token.connect(walletA).transfer(walletB.address, tokens(100));
    await token.connect(walletA).approve(walletB.address, tokens(50));
    await token
      .connect(walletB)
      .transferFrom(walletA.address, walletC.address, tokens(30));

    await expect(
      token
        .connect(walletB)
        .transferFrom(walletA.address, walletC.address, tokens(21))
    )
      .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance")
      .withArgs(walletB.address, tokens(20), tokens(21));

    expect(await token.balanceOf(walletA.address)).to.equal(tokens(999870));
    expect(await token.balanceOf(walletB.address)).to.equal(tokens(100));
    expect(await token.balanceOf(walletC.address)).to.equal(tokens(30));
    expect(await token.allowance(walletA.address, walletB.address)).to.equal(
      tokens(20)
    );
  });

  it("6. Insufficient balance rejection: C attempts transfer(B, 31) -> reverts ERC20InsufficientBalance", async function () {
    const { token, walletA, walletB, walletC } = await deployFixture();
    await token.connect(walletA).transfer(walletB.address, tokens(100));
    await token.connect(walletA).approve(walletB.address, tokens(50));
    await token
      .connect(walletB)
      .transferFrom(walletA.address, walletC.address, tokens(30));

    await expect(
      token.connect(walletC).transfer(walletB.address, tokens(31))
    )
      .to.be.revertedWithCustomError(token, "ERC20InsufficientBalance")
      .withArgs(walletC.address, tokens(30), tokens(31));

    expect(await token.balanceOf(walletB.address)).to.equal(tokens(100));
    expect(await token.balanceOf(walletC.address)).to.equal(tokens(30));
  });

  it("7. Allowance revocation: A calls approve(B, 0) -> allowance = 0, totalSupply remains 1,000,000", async function () {
    const { token, walletA, walletB, walletC } = await deployFixture();
    await token.connect(walletA).approve(walletB.address, tokens(50));
    expect(await token.allowance(walletA.address, walletB.address)).to.equal(
      tokens(50)
    );

    await expect(token.connect(walletA).approve(walletB.address, 0n))
      .to.emit(token, "Approval")
      .withArgs(walletA.address, walletB.address, 0n);

    expect(await token.allowance(walletA.address, walletB.address)).to.equal(0n);
    expect(await token.totalSupply()).to.equal(ONE_MILLION);

    await expect(
      token
        .connect(walletB)
        .transferFrom(walletA.address, walletC.address, tokens(1))
    )
      .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance")
      .withArgs(walletB.address, 0n, tokens(1));
  });

  it("8. Rejects invalid receiver / spender involving ZeroAddress", async function () {
    const { token, walletA, walletB } = await deployFixture();

    await expect(
      token.connect(walletA).transfer(ethers.ZeroAddress, tokens(1))
    )
      .to.be.revertedWithCustomError(token, "ERC20InvalidReceiver")
      .withArgs(ethers.ZeroAddress);

    await expect(
      token.connect(walletA).approve(ethers.ZeroAddress, tokens(10))
    )
      .to.be.revertedWithCustomError(token, "ERC20InvalidSpender")
      .withArgs(ethers.ZeroAddress);

    await token.connect(walletA).approve(walletB.address, tokens(10));
    await expect(
      token
        .connect(walletB)
        .transferFrom(walletA.address, ethers.ZeroAddress, tokens(5))
    )
      .to.be.revertedWithCustomError(token, "ERC20InvalidReceiver")
      .withArgs(ethers.ZeroAddress);
  });

  it("9. Reading challenge award workflow (10 LCT to B) and exposes no mint, burn, ownable, or payable methods", async function () {
    const { token, walletA, walletB } = await deployFixture();
    const beforeB = await token.balanceOf(walletB.address);

    await expect(token.connect(walletA).transfer(walletB.address, tokens(10)))
      .to.emit(token, "Transfer")
      .withArgs(walletA.address, walletB.address, tokens(10));

    const afterB = await token.balanceOf(walletB.address);
    expect(afterB - beforeB).to.equal(tokens(10));
    expect(await token.totalSupply()).to.equal(ONE_MILLION);

    const functionFragments = token.interface.fragments.filter(
      (f) => f.type === "function"
    );
    const functionNames = functionFragments.map((f) => f.name.toLowerCase());

    expect(functionNames).to.not.include("mint");
    expect(functionNames).to.not.include("burn");
    expect(functionNames).to.not.include("burnfrom");
    expect(functionNames).to.not.include("owner");
    expect(functionNames).to.not.include("transferownership");
    expect(functionNames).to.not.include("renounceownership");

    const payableFunctions = functionFragments.filter(
      (f) => f.stateMutability === "payable"
    );
    expect(payableFunctions).to.have.lengthOf(0);
  });

  it("10. Complete sequential acceptance scenario preserves exact balances and fixed supply", async function () {
    const { token, walletA, walletB, walletC } = await deployFixture();

    await token.connect(walletA).transfer(walletB.address, tokens(100));
    await token.connect(walletA).approve(walletB.address, tokens(50));
    await token
      .connect(walletB)
      .transferFrom(walletA.address, walletC.address, tokens(30));

    await expect(
      token
        .connect(walletB)
        .transferFrom(walletA.address, walletC.address, tokens(21))
    ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");

    await expect(
      token.connect(walletC).transfer(walletB.address, tokens(31))
    ).to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");

    await token.connect(walletA).approve(walletB.address, 0n);

    expect(await token.balanceOf(walletA.address)).to.equal(tokens(999870));
    expect(await token.balanceOf(walletB.address)).to.equal(tokens(100));
    expect(await token.balanceOf(walletC.address)).to.equal(tokens(30));
    expect(await token.allowance(walletA.address, walletB.address)).to.equal(0n);
    expect(await token.totalSupply()).to.equal(ONE_MILLION);
  });

  it("11. Rejects unauthorized delegated transfer when caller has no allowance", async function () {
    const { token, walletA, walletB, walletC } = await deployFixture();

    await expect(
      token
        .connect(walletC)
        .transferFrom(walletA.address, walletB.address, tokens(1))
    )
      .to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance")
      .withArgs(walletC.address, 0n, tokens(1));
  });

  it("12. Rejects direct ETH transfers because contract has no payable functions or fallback", async function () {
    const { token, walletA } = await deployFixture();
    const contractAddress = await token.getAddress();

    await expect(
      walletA.sendTransaction({
        to: contractAddress,
        value: ethers.parseEther("0.1"),
      })
    ).to.be.reverted;
  });
});
