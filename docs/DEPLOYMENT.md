# Deployment Guide

Complete guide for deploying Deepchand Token (DCT) to testnet and mainnet.

## Table of Contents

1. [Pre-Deployment Checklist](#pre-deployment-checklist)
2. [Environment Setup](#environment-setup)
3. [Deploy to Testnet](#deploy-to-testnet)
4. [Deploy to Mainnet](#deploy-to-mainnet)
5. [Post-Deployment Steps](#post-deployment-steps)
6. [Verification](#verification)
7. [Security Best Practices](#security-best-practices)

## Pre-Deployment Checklist

### Code Preparation

- [ ] All tests passing (`npm test`)
- [ ] Code coverage >95%
- [ ] Contracts compiled without warnings
- [ ] Static analysis (Slither) reviewed
- [ ] Security audit completed (for mainnet)
- [ ] Bug bounty program ready
- [ ] Documentation complete

### Configuration

- [ ] Treasury multisig address prepared (2-of-3 minimum)
- [ ] Admin addresses identified
- [ ] Vesting schedules finalized
- [ ] Airdrop recipients list prepared
- [ ] DEX liquidity strategy defined
- [ ] Protection window duration decided (default: 30 minutes)
- [ ] Timelock delay set (default: 24 hours)

### Infrastructure

- [ ] RPC endpoints configured (Alchemy/Infura)
- [ ] Etherscan API key obtained
- [ ] Hardware wallet for deployment ready
- [ ] Backup deployment key secured
- [ ] Gas price monitoring setup
- [ ] Deployment machine secured

### Legal & Compliance

- [ ] Legal review completed
- [ ] Terms of Service prepared
- [ ] Privacy Policy ready
- [ ] Token classification determined
- [ ] Jurisdictional restrictions identified
- [ ] Marketing materials compliant

## Environment Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Create `.env` file:

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
# RPC URLs
SEPOLIA_RPC_URL=https://eth-sepolia.g.alchemy.com/v2/YOUR_API_KEY
MAINNET_RPC_URL=https://eth-mainnet.g.alchemy.com/v2/YOUR_API_KEY

# Deployment private key (use hardware wallet for mainnet!)
PRIVATE_KEY=0x...

# Etherscan API key for verification
ETHERSCAN_API_KEY=your_etherscan_api_key

# Multisig and admin addresses
MULTISIG_ADDRESS=0x...
ADMIN_ADDRESS=0x...

# Gas reporting
REPORT_GAS=true
COINMARKETCAP_API_KEY=your_cmc_api_key
```

### 3. Verify Configuration

```bash
# Check network connectivity
npx hardhat run scripts/check-network.ts --network sepolia

# Verify deployer balance
npx hardhat run scripts/check-balance.ts --network sepolia
```

## Deploy to Testnet

### 1. Deploy Core Contracts

```bash
npm run deploy:sepolia
```

This will deploy:
- DeepChandToken
- TokenVesting
- TradingGuard
- TimelockController

Deployment info saved to `deployments/sepolia-11155111.json`

### 2. Verify Contracts

```bash
npm run verify
```

### 3. Set Up Vesting

Create `data/vesting-schedules.json`:

```json
[
  {
    "beneficiary": "0x...",
    "category": "Team",
    "amount": "15000000000000000000000000",
    "cliffMonths": 6,
    "durationMonths": 24,
    "revocable": false
  }
]
```

Transfer tokens to vesting contract:

```bash
npx hardhat run scripts/transfer-to-vesting.ts --network sepolia
```

Create vesting schedules:

```bash
npx hardhat run scripts/create-vesting.ts --network sepolia
```

### 4. Deploy Airdrop

Create `data/airdrop-recipients.json`:

```json
[
  {
    "address": "0x...",
    "amount": "1000000000000000000000"
  }
]
```

Deploy airdrop contract:

```bash
npx hardhat run scripts/deploy-airdrop.ts --network sepolia
```

Transfer tokens to airdrop contract:

```bash
npx hardhat run scripts/transfer-to-airdrop.ts --network sepolia
```

### 5. Configure Trading Guard

Whitelist DEX and contracts:

```bash
npx hardhat run scripts/configure-trading-guard.ts --network sepolia
```

### 6. Test Everything

- [ ] Test token transfers
- [ ] Test vesting claims
- [ ] Test airdrop claims
- [ ] Test pause/unpause
- [ ] Test blocklist
- [ ] Test trading guard
- [ ] Test timelock operations

## Deploy to Mainnet

### Pre-Mainnet Checklist

- [ ] All testnet testing complete
- [ ] Security audit completed and issues resolved
- [ ] Bug bounty program active
- [ ] Multisig wallet configured
- [ ] Gas price acceptable
- [ ] Team ready for monitoring
- [ ] Community announcement prepared

### 1. Final Configuration Review

Review all addresses in `.env`:

```bash
# CRITICAL: Use multisig for treasury and admin on mainnet!
MULTISIG_ADDRESS=0x... (verified multisig)
ADMIN_ADDRESS=0x... (verified multisig or timelock)
```

### 2. Deploy with Hardware Wallet

**IMPORTANT:** Use hardware wallet (Ledger/Trezor) for mainnet deployment.

```bash
# Deploy to mainnet
npm run deploy:mainnet
```

### 3. Verify Immediately

```bash
npm run verify
```

### 4. Transfer Initial Liquidity

```bash
# Transfer tokens for DEX liquidity
npx hardhat run scripts/setup-liquidity.ts --network mainnet
```

### 5. Configure Everything

```bash
# Set up vesting
npx hardhat run scripts/create-vesting.ts --network mainnet

# Deploy airdrop
npx hardhat run scripts/deploy-airdrop.ts --network mainnet

# Configure trading guard
npx hardhat run scripts/configure-trading-guard.ts --network mainnet
```

### 6. Transfer Admin Rights

**CRITICAL STEP:** Transfer admin rights to multisig/timelock

```bash
npx hardhat run scripts/transfer-admin.ts --network mainnet
```

### 7. Enable Trading

Schedule trading to start at TGE time:

```bash
npx hardhat run scripts/enable-trading.ts --network mainnet
```

## Post-Deployment Steps

### Immediate Actions (Day 0)

1. **Verify all contracts on Etherscan**
   - Check bytecode matches
   - Verify source code
   - Add contract metadata

2. **Announce contract addresses**
   - Website
   - Twitter
   - Discord/Telegram
   - GitHub

3. **Set up monitoring**
   - Contract events
   - Token transfers
   - Vesting claims
   - Airdrop claims

4. **Add liquidity to DEX**
   - Uniswap v3
   - Set initial price
   - Monitor slippage

### First Week

1. **Monitor all activity**
   - Check for unusual transactions
   - Monitor gas usage
   - Track holder growth
   - Watch for bot activity

2. **Community support**
   - Answer questions
   - Help with claims
   - Resolve issues

3. **Apply for listings**
   - CoinGecko
   - CoinMarketCap
   - DEX aggregators

### First Month

1. **Analytics setup**
   - Dune dashboards
   - The Graph subgraph
   - Holder analytics

2. **Partner integrations**
   - Enable partner payments
   - Set up discounts
   - Configure tipping

3. **Governance preparation**
   - Prepare proposals
   - Set up voting
   - Community engagement

## Verification

### Manual Verification

Verify each contract on Etherscan:

```bash
# Token
npx hardhat verify --network mainnet <TOKEN_ADDRESS> <TREASURY> <ADMIN>

# Vesting
npx hardhat verify --network mainnet <VESTING_ADDRESS> <TOKEN_ADDRESS>

# Airdrop
npx hardhat verify --network mainnet <AIRDROP_ADDRESS> <TOKEN_ADDRESS> <MERKLE_ROOT> <DEADLINE>

# Trading Guard
npx hardhat verify --network mainnet <GUARD_ADDRESS> <PROTECTION_WINDOW>

# Timelock
npx hardhat verify --network mainnet <TIMELOCK_ADDRESS> <DELAY> [<PROPOSERS>] [<EXECUTORS>] <ADMIN>
```

### Automated Verification

```bash
npm run verify
```

### Verification Checklist

- [ ] All contracts verified on Etherscan
- [ ] Source code matches deployed bytecode
- [ ] Constructor arguments correct
- [ ] Contract metadata uploaded
- [ ] README linked
- [ ] License displayed

## Security Best Practices

### Deployment Security

1. **Use Hardware Wallet**
   - Never use hot wallet for mainnet
   - Ledger or Trezor recommended
   - Multiple signers for multisig

2. **Secure Environment**
   - Deploy from secure, clean machine
   - No malware/keyloggers
   - Encrypted hard drive
   - Air-gapped if possible

3. **Key Management**
   - Never commit private keys
   - Use environment variables
   - Encrypted backups
   - Secure key storage

### Operational Security

1. **Admin Key Management**
   - Use multisig (minimum 2-of-3)
   - Hardware wallets for all signers
   - Timelock for all admin actions
   - Regular key rotation

2. **Monitoring**
   - Set up alerts for all admin actions
   - Monitor unusual activity
   - Track all token movements
   - Watch for exploits

3. **Emergency Procedures**
   - Pause functionality ready
   - Emergency contacts list
   - Incident response plan
   - Communication channels prepared

### Post-Deployment Security

1. **Regular Reviews**
   - Weekly security checks
   - Monthly admin key rotation
   - Quarterly contract reviews
   - Annual security audits

2. **Bug Bounty**
   - Active bug bounty program
   - Clear reporting process
   - Fast response time
   - Fair rewards

3. **Community Communication**
   - Transparent operations
   - Regular updates
   - Security disclosures
   - Incident reports

## Troubleshooting

### Common Issues

**Deployment Fails**
- Check gas price and limit
- Verify RPC endpoint
- Check deployer balance
- Review error messages

**Verification Fails**
- Check constructor arguments
- Verify compiler version
- Check optimization settings
- Try manual verification

**Transaction Reverts**
- Check gas limit
- Verify parameters
- Check contract state
- Review error messages

### Getting Help

- Documentation: https://docs.deepchand.com
- Discord: https://discord.gg/deepchand
- Email: support@deepchand.com
- GitHub Issues: https://github.com/YOUR_ORG/deepchand-token/issues

## Rollback Plan

If critical issues found post-deployment:

1. **Immediate Actions**
   - Pause contract if possible
   - Notify community
   - Stop all distributions
   - Disable trading if needed

2. **Assessment**
   - Identify issue severity
   - Calculate affected users
   - Determine fix options
   - Plan resolution

3. **Resolution**
   - Deploy fix if possible
   - Migrate if necessary
   - Compensate affected users
   - Document incident

## Maintenance

### Regular Tasks

**Weekly**
- Monitor contract activity
- Review security alerts
- Check vesting claims
- Update community

**Monthly**
- Review admin actions
- Check gas optimizations
- Update documentation
- Plan upgrades

**Quarterly**
- Security review
- Performance analysis
- Community feedback
- Roadmap update

---

**Remember:** Mainnet deployment is permanent. Test thoroughly on testnet first!
