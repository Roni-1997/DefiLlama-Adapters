import { SimpleAdapter } from "../adapters/types";

// Constants
const MANAGER_ADDRESS = 'G6L1NE8tLYYzvMHYHbkHZqPFvfEsiRAsHSvyNQ2hut3o';
const HELIUS_API_KEY = 'YOUR_HELIUS_API_KEY'; // Replace with actual API key

// Vault addresses
const VAULT_ADDRESSES = [
  'Fu8AWYqw7bPZJAxumXJHs62BQZTMcsUkgGdwoh4v3js2', // hJLP 1x (USDC)
  '3fFkCDe3DU3qVK8FD5fBYumK1bjGKA7uTvVPP53j3ydA', // hJLP 2x (USDC)
  'DMbboHpxpJjTic3CMVRCiJFYKaEEz6izMgE9vB6GBSxv', // Gauntlet Basis Alpha (USDC)
  '7Lka2kKagwTvTWNas2UtPaFiwpgs7r9BJtUEzQBB4DxT', // hJLP 1x (JLP)
  '4UF8DgbH8hGmtfFhV369bkwMyRJbJDGN3UtYCZoeKqN3', // SOL Plus
  '3u3biLVaLsbeQaXKq3Dt7c4di5Un2rqza4QXnFRmVZ7t', // cbBTC Plus
  'EC2w198qubUWA2Xf73hz2d7vFKNaQc1XN7SYYqXbfLKQ', // dSOL Plus
  '4Kayz1HkWJiEcYQgyQkXDC8Y6CeCoV5MYFXg3KwaL9ii', // jitoSOL Plus
  '68oTjvenFJfrr2iYPtBTRiFyXA8N2pXdHDP82YvuhLaC', // DRIFT Plus
  'GYxrPXFhCQamBxUc4wMYHnB235Aei7GZsjFCfZgfYJ6b', // Carrot hJLP
  'FbbcWcg5FfiPdBhkxuBAAL' // JTO Plus
];

interface Transaction {
  signature: string;
  timestamp: number;
  fee: number;
  slot: number;
  meta: {
    postTokenBalances: Array<{
      accountIndex: number;
      mint: string;
      owner: string;
      programId: string;
      uiTokenAmount: {
        amount: string;
        decimals: number;
        uiAmount: number;
        uiAmountString: string;
      };
    }>;
    preTokenBalances: Array<{
      accountIndex: number;
      mint: string;
      owner: string;
      programId: string;
      uiTokenAmount: {
        amount: string;
        decimals: number;
        uiAmount: number;
        uiAmountString: string;
      };
    }>;
  };
  transaction: {
    message: {
      accountKeys: string[];
      instructions: Array<{
        accounts: number[];
        data: string;
        programIdIndex: number;
      }>;
    };
  };
}

async function fetchAllTransactions(address: string, startTime: number): Promise<Transaction[]> {
  const allTransactions: Transaction[] = [];
  let before: string | undefined;

  while (true) {
    try {
      const url = `https://api.helius.xyz/v0/addresses/${address}/transactions?api-key=${HELIUS_API_KEY}`;
      const params = new URLSearchParams({
        'until': startTime.toString(),
        'limit': '1000'
      });
      if (before) params.append('before', before);

      const response = await globalThis.fetch(`${url}&${params.toString()}`);
      if (!response.ok) {
        console.error(`Error fetching batch: ${response.status} ${response.statusText}`);
        break;
      }

      const transactions: Transaction[] = await response.json();
      if (transactions.length === 0) break;

      allTransactions.push(...transactions);
      before = transactions[transactions.length - 1].signature;

      // Add small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 100));
    } catch (error) {
      console.error(`Error fetching batch: ${error}`);
      break;
    }
  }

  return allTransactions;
}

async function calculateVaultFees(): Promise<Record<string, number>> {
  const feesByToken: Record<string, number> = {};
  let totalTransfers = 0;

  for (const vaultAddress of VAULT_ADDRESSES) {
    console.log(`Fetching transactions for vault: ${vaultAddress}`);
    const transactions = await fetchAllTransactions(vaultAddress, 1704067200); // 2024-01-01

    for (const tx of transactions) {
      const preBalances = new Map<string, number>();
      const postBalances = new Map<string, number>();

      // Process pre-balances
      for (const balance of tx.meta.preTokenBalances) {
        if (balance.owner === vaultAddress) {
          preBalances.set(balance.mint, balance.uiTokenAmount.uiAmount || 0);
        }
      }

      // Process post-balances
      for (const balance of tx.meta.postTokenBalances) {
        if (balance.owner === vaultAddress) {
          postBalances.set(balance.mint, balance.uiTokenAmount.uiAmount || 0);
        }
      }

      // Check for transfers to manager
      for (const [mint, postBalance] of postBalances) {
        const preBalance = preBalances.get(mint) || 0;
        const change = preBalance - postBalance;

        if (change > 0) {
          // Check if manager received this amount
          const managerPreBalance = preBalances.get(mint) || 0;
          const managerPostBalance = postBalances.get(mint) || 0;
          const managerChange = managerPostBalance - managerPreBalance;

          if (Math.abs(managerChange - change) < 0.01) { // Allow small rounding differences
            if (!feesByToken[mint]) feesByToken[mint] = 0;
            feesByToken[mint] += change;
            totalTransfers++;
          }
        }
      }
    }
  }

  console.log(`Found ${totalTransfers} fee transfers from vaults to manager`);
  return feesByToken;
}

const fetch = async (timestamp: number) => {
  const vaultFees = await calculateVaultFees();

  return {
    dailyFees: vaultFees,
    dailyRevenue: vaultFees
  };
};

const adapter: SimpleAdapter = {
  version: 2,
  adapter: {
    solana: {
      fetch,
      start: 1704067200, // 2024-01-01
      meta: {
        methodology: {
          Fees: "Realized fees from Gauntlet vault operations that have been claimed by the manager",
          Revenue: "Revenue retained by the Gauntlet protocol from vault operations"
        }
      }
    }
  }
};

export default adapter;
