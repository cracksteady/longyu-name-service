
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract LongyuNameService {
    uint256 public registrationFee = 0.001 ether;

    struct NameRecord {
        address owner;
        address walletAddress;
    }

    mapping(string => NameRecord) private names;

    event NameRegistered(
        string name,
        address indexed owner,
        address walletAddress
    );

    event AddressUpdated(
        string name,
        address indexed owner,
        address oldAddress,
        address newAddress
    );

    event RegistrationFeeUpdated(uint256 newFee);
    
    address public immutable contractOwner;

    constructor() {
        contractOwner = msg.sender;
    }

    function registerName(
        string calldata name,
        address walletAddress
    ) external payable {
        require(isValidName(name), "Invalid name: use 1-32 lowercase letters or numbers");
        require(walletAddress != address(0), "Invalid wallet address");
        require(names[name].owner == address(0), "Name already registered");
        require(msg.value == registrationFee, "Incorrect registration fee");

        names[name] = NameRecord({
            owner: msg.sender,
            walletAddress: walletAddress
        });

        emit NameRegistered(name, msg.sender, walletAddress);
    }

    function updateAddress(
        string calldata name,
        address newWalletAddress
    ) external {
        require(names[name].owner == msg.sender, "Not the name owner");
        require(newWalletAddress != address(0), "Invalid wallet address");

        address oldAddress = names[name].walletAddress;
        names[name].walletAddress = newWalletAddress;

        emit AddressUpdated(
            name,
            msg.sender,
            oldAddress,
            newWalletAddress
        );
    }

    function resolveName(
        string calldata name
    ) external view returns (address) {
        require(names[name].owner != address(0), "Name not found");
        return names[name].walletAddress;
    }

    function getNameOwner(
        string calldata name
    ) external view returns (address) {
        return names[name].owner;
    }

    function setRegistrationFee(uint256 newFee) external {
        require(msg.sender == contractOwner, "Only contract owner");
        require(newFee > 0, "Fee must be greater than zero");   
        registrationFee = newFee;

        emit RegistrationFeeUpdated(newFee);
    }

    function withdrawFees() external {
        require(msg.sender == contractOwner, "Only contract owner");

        uint256 balance = address(this).balance;
        require(balance > 0, "No fees to withdraw");

        (bool success, ) = payable(contractOwner).call{value: balance}("");
        require(success, "Withdrawal failed");
    }


function isValidName(string memory name) internal pure returns (bool) {
    bytes memory nameBytes = bytes(name);

    if (nameBytes.length == 0 || nameBytes.length > 32) {
        return false;
    }

    for (uint256 i = 0; i < nameBytes.length; i++) {
        bytes1 char = nameBytes[i];

        bool isLowercase = char >= 0x61 && char <= 0x7A;
        bool isNumber = char >= 0x30 && char <= 0x39;

        if (!isLowercase && !isNumber) {
            return false;
        }
    }

    return true;
}

}