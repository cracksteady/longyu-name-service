
import { expect } from "chai";
import { network } from "hardhat";

const { ethers } = await network.create();

describe("LongyuNameService", function () {
  const registrationFee = ethers.parseEther("0.001");

  async function deployNameService() {
    const [owner, alice, bob] = await ethers.getSigners();

    const nameService = await ethers.deployContract("LongyuNameService") as any;

    return { nameService, owner, alice, bob };
  }

  it("Should register a name with the correct fee", async function () {
    const { nameService, alice } = await deployNameService();

    await nameService.connect(alice).registerName(
      "jared",
      alice.address,
      { value: registrationFee }
    );

    expect(await nameService.resolveName("jared")).to.equal(alice.address);
    expect(await nameService.getNameOwner("jared")).to.equal(alice.address);
  });

  it("Should reject duplicate names", async function () {
    const { nameService, alice, bob } = await deployNameService();

    await nameService.connect(alice).registerName(
      "jared",
      alice.address,
      { value: registrationFee }
    );

    await expect(
      nameService.connect(bob).registerName(
        "jared",
        bob.address,
        { value: registrationFee }
      )
    ).to.be.revertedWith("Name already registered");
  });

  it("Should reject invalid names", async function () {
    const { nameService, alice } = await deployNameService();

    const invalidNames = ["Jared", "jared_123", "jared-name", "jared.long", ""];

    for (const name of invalidNames) {
      await expect(
        nameService.connect(alice).registerName(
          name,
          alice.address,
          { value: registrationFee }
        )
      ).to.be.revertedWith(
        "Invalid name: use 1-32 lowercase letters or numbers"
      );
    }
  });

  it("Should reject incorrect registration fees", async function () {
    const { nameService, alice } = await deployNameService();

    await expect(
      nameService.connect(alice).registerName(
        "jared",
        alice.address,
        { value: ethers.parseEther("0.0005") }
      )
    ).to.be.revertedWith("Incorrect registration fee");
  });

  it("Should allow the owner to update their wallet address", async function () {
    const { nameService, alice, bob } = await deployNameService();

    await nameService.connect(alice).registerName(
      "jared",
      alice.address,
      { value: registrationFee }
    );

    await nameService.connect(alice).updateAddress("jared", bob.address);

    expect(await nameService.resolveName("jared")).to.equal(bob.address);
  });

  it("Should prevent other users from updating someone else's name", async function () {
    const { nameService, alice, bob } = await deployNameService();

    await nameService.connect(alice).registerName(
      "jared",
      alice.address,
      { value: registrationFee }
    );

    await expect(
      nameService.connect(bob).updateAddress("jared", bob.address)
    ).to.be.revertedWith("Not the name owner");
  });

  it("Should allow only the contract owner to change the registration fee", async function () {
    const { nameService, owner, alice } = await deployNameService();

    await nameService.connect(owner).setRegistrationFee(
      ethers.parseEther("0.002")
    );

    expect(await nameService.registrationFee()).to.equal(
      ethers.parseEther("0.002")
    );

    await expect(
      nameService.connect(alice).setRegistrationFee(
        ethers.parseEther("0.003")
      )
    ).to.be.revertedWith("Only contract owner");
  });


  it("Should reject registration to the zero address", async function () {
    const { nameService, alice } = await deployNameService();

    await expect(
      nameService.connect(alice).registerName(
        "jared",
        ethers.ZeroAddress,
        { value: registrationFee }
      )
    ).to.be.revertedWith("Invalid wallet address");
  });

  it("Should reject names longer than 32 characters", async function () {
    const { nameService, alice } = await deployNameService();

    const longName = "a".repeat(33);

    await expect(
      nameService.connect(alice).registerName(
        longName,
        alice.address,
        { value: registrationFee }
      )
    ).to.be.revertedWith(
      "Invalid name: use 1-32 lowercase letters or numbers"
    );
  });

  it("Should allow the contract owner to withdraw registration fees", async function () {
    const { nameService, owner, alice } = await deployNameService();

    await nameService.connect(alice).registerName(
      "jared",
      alice.address,
      { value: registrationFee }
    );

    const balanceBefore = await ethers.provider.getBalance(owner.address);

    const tx = await nameService.connect(owner).withdrawFees();
    const receipt = await tx.wait();

    const gasUsed = receipt!.gasUsed * BigInt(receipt!.gasPrice);
    const balanceAfter = await ethers.provider.getBalance(owner.address);

    expect(balanceAfter).to.equal(
      balanceBefore + registrationFee - gasUsed
    );

    expect(await ethers.provider.getBalance(await nameService.getAddress()))
      .to.equal(0n);
  });

  it("Should prevent non-owners from withdrawing fees", async function () {
    const { nameService, alice, bob } = await deployNameService();

    await nameService.connect(alice).registerName(
      "jared",
      alice.address,
      { value: registrationFee }
    );

    await expect(
      nameService.connect(bob).withdrawFees()
    ).to.be.revertedWith("Only contract owner");
  });


it("Should prevent the owner from setting the registration fee to zero", async function () {
  const { nameService, owner } = await deployNameService();

  await expect(
    nameService.connect(owner).setRegistrationFee(0n)
  ).to.be.revertedWith("Fee must be greater than zero");
});


it("Should preserve the original owner after a duplicate registration attempt", async function () {
  const { nameService, alice, bob } = await deployNameService();

  await nameService.connect(alice).registerName(
    "jared",
    alice.address,
    { value: registrationFee }
  );

  await expect(
    nameService.connect(bob).registerName(
      "jared",
      bob.address,
      { value: registrationFee }
    )
  ).to.be.revertedWith("Name already registered");

  expect(await nameService.getNameOwner("jared")).to.equal(alice.address);
  expect(await nameService.resolveName("jared")).to.equal(alice.address);
});

});
