# Deepchand Token (DCT)

A utility/community token designed to power rewards, governance-lite polling, and ecosystem payments across Deepchand-branded apps, partners, and community campaigns.

[![Tests](https://github.com/YOUR_ORG/deepchand-token/actions/workflows/test.yml/badge.svg)](https://github.com/YOUR_ORG/deepchand-token/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

## Overview

- **Token Name:** Deepchand Token
- **Symbol:** DCT
- **Decimals:** 18
- **Total Supply:** 1,000,000,000 DCT (1 Billion)
- **Standard:** ERC-20
- **Primary Chain:** Ethereum

## Features

### Core Token Features
- ✅ Fixed supply (no minting)
- ✅ Role-based access control (Admin, Pauser, Distributor)
- ✅ Pausable transfers for emergencies
- ✅ Blocklist functionality for anti-bot protection
- ✅ EIP-2612 permit support for gasless approvals

### Vesting System
- ✅ Cliff periods before vesting starts
- ✅ Linear vesting over custom durations
- ✅ Revocable schedules (for advisors)
- ✅ Multiple beneficiaries support
- ✅ Detailed vesting analytics

### Airdrop Distribution
- ✅ Merkle tree-based claims (gas efficient)
- ✅ Single claim per address
- ✅ Pausable claims
- ✅ Configurable deadlines
- ✅ Batch eligibility checks

### Anti-Bot Protection
- ✅ Trading guard with protection window
- ✅ Whitelist for DEX/contracts
- ✅ Bot detection and blocking
- ✅ Scheduled trading activation

### Security
- ✅ Timelock controller for admin actions
- ✅ Comprehensive test coverage
- ✅ CI/CD with automated testing
- ✅ Static analysis with Slither
- ✅ Ready for professional audit

## Project Structure

```
deepchand-token/
├── contracts/              # Solidity smart contracts
│   ├── DeepChandToken.sol
│   ├── TokenVesting.sol
│   ├── MerkleAirdrop.sol
│   ├── TradingGuard.sol
│   └── TimelockController.sol
├── test/                   # Comprehensive test suite
├── scripts/                # Deployment and utility scripts
│   ├── deploy.ts
│   ├── deploy-airdrop.ts
│   ├── create-vesting.ts
│   └── verify.ts
├── app/                    # Next.js claim portal
├── docs/                   # Documentation
├── data/                   # Vesting and airdrop data
└── deployments/            # Deployment addresses
```

## Quick Start

### Prerequisites

- Node.js >= 18
- npm or yarn
- Git

### Installation

```bash
# Clone the repository
git clone https://github.com/YOUR_ORG/deepchand-token.git
cd deepchand-token

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env with your configuration
```

### Compile Contracts

```bash
npm run compile
```

### Run Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run with gas reporting
REPORT_GAS=true npm test
```

### Deploy

```bash
# Deploy to Sepolia testnet
npm run deploy:sepolia

# Deploy to mainnet (be careful!)
npm run deploy:mainnet
```

### Verify Contracts

```bash
# Set environment variables first
export ETHERSCAN_API_KEY=your_api_key
export MULTISIG_ADDRESS=your_multisig
export ADMIN_ADDRESS=your_admin

# Verify contracts
npm run verify
```

## Deployment Guide

See [DEPLOYMENT.md](./docs/DEPLOYMENT.md) for detailed deployment instructions.

### Quick Deployment Checklist

- [ ] Update `.env` with RPC URLs and private key
- [ ] Set treasury and admin addresses
- [ ] Deploy core contracts (`npm run deploy:sepolia`)
- [ ] Verify contracts on Etherscan
- [ ] Transfer tokens to vesting contract
- [ ] Create vesting schedules
- [ ] Deploy airdrop with merkle root
- [ ] Transfer tokens to airdrop contract
- [ ] Configure TradingGuard whitelist
- [ ] Enable trading before TGE
- [ ] Transfer admin roles to multisig/timelock
- [ ] Announce contract addresses

## Tokenomics

### Supply Distribution

| Allocation | Percentage | Amount | Cliff | Vesting |
|------------|------------|--------|-------|---------|
| Community & Airdrops | 35% | 350M DCT | None | 24 months programmatic |
| Ecosystem & Partners | 20% | 200M DCT | 3 months | Linear 24 months |
| Liquidity & Market Making | 10% | 100M DCT | None | TGE |
| Team & Advisors | 15% | 150M DCT | 6 months | Linear 24 months |
| Treasury / Operations | 15% | 150M DCT | 1 month | Linear 36 months |
| Public Sale (optional) | 5% | 50M DCT | None | TGE |

### Utility

- **Rewards & Incentives:** Earn DCT through community activities
- **Governance Polling:** Participate in community decisions
- **Partner Discounts:** Use DCT for discounts with ecosystem partners
- **Creator Tipping:** Tip content creators and streamers
- **Access Control:** Gated content and features

See [TOKENOMICS.md](./docs/TOKENOMICS.md) for detailed tokenomics.

## Contract Addresses

### Mainnet (Ethereum)
- **Token:** `TBD`
- **Vesting:** `TBD`
- **Airdrop:** `TBD`
- **TradingGuard:** `TBD`
- **Timelock:** `TBD`

### Testnet (Sepolia)
- **Token:** `TBD`
- **Vesting:** `TBD`
- **Airdrop:** `TBD`
- **TradingGuard:** `TBD`
- **Timelock:** `TBD`

## Security

### Audits

- ⏳ Audit pending - scheduled with [AUDIT_FIRM]
- ⏳ Bug bounty program launching on Immunefi

### Best Practices

- Fixed supply with no minting capability
- Role-based access control
- Timelock for admin actions (24-48h delay)
- Emergency pause functionality
- Comprehensive test coverage (>95%)
- Automated CI/CD testing
- Static analysis with Slither

### Reporting Vulnerabilities

Please report security vulnerabilities to security@deepchand.com

**Do not create public GitHub issues for security vulnerabilities.**

## Testing

```bash
# Run all tests
npm test

# Run specific test file
npx hardhat test test/DeepChandToken.test.ts

# Run with coverage
npm run test:coverage

# Run with gas reporting
REPORT_GAS=true npm test
```

### Test Coverage Goals

- Line coverage: >95%
- Branch coverage: >90%
- Function coverage: 100%

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](./CONTRIBUTING.md) for guidelines.

### Development Workflow

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](./LICENSE) file for details.

## Links

- **Website:** https://deepchand.com
- **Documentation:** https://docs.deepchand.com
- **Twitter:** https://twitter.com/deepchand
- **Discord:** https://discord.gg/deepchand
- **Telegram:** https://t.me/deepchand

## Acknowledgments

- Built with [Hardhat](https://hardhat.org/)
- Uses [OpenZeppelin Contracts](https://openzeppelin.com/contracts/)
- Claim portal powered by [RainbowKit](https://www.rainbowkit.com/)

---

**⚠️ Disclaimer:** This smart contract has not been audited yet. Use at your own risk. Always test thoroughly on testnet before mainnet deployment.
