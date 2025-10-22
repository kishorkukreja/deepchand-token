# DCT Claim Portal

A web application for claiming Deepchand Token (DCT) airdrops.

## Features

- Connect wallet (MetaMask, WalletConnect, Coinbase Wallet, etc.)
- Check airdrop eligibility
- Claim airdrop tokens
- View claim history
- Responsive design for mobile and desktop

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables:
Create a `.env.local` file with:
```
NEXT_PUBLIC_CHAIN_ID=1
NEXT_PUBLIC_TOKEN_ADDRESS=0x...
NEXT_PUBLIC_AIRDROP_ADDRESS=0x...
```

3. Place merkle proofs JSON file in `public/data/proofs.json`

4. Run development server:
```bash
npm run dev
```

5. Build for production:
```bash
npm run build
npm start
```

## Deployment

Deploy to Vercel, Netlify, or any hosting platform that supports Next.js.

For static export:
```bash
npm run build
```

## Configuration

### Supported Networks

- Ethereum Mainnet (Chain ID: 1)
- Sepolia Testnet (Chain ID: 11155111)
- Polygon (Chain ID: 137)
- Polygon Amoy (Chain ID: 80002)

### Wallet Support

- MetaMask
- WalletConnect (Rainbow, Trust Wallet, etc.)
- Coinbase Wallet
- And more via RainbowKit

## Security

- Client-side merkle proof verification
- No private keys stored
- All transactions signed by user's wallet
- Contract interaction via ethers.js

## License

MIT
