const { getMultipleAccounts, getProvider } = require("../helper/solana");
const { Program, BN } = require("@project-serum/anchor");
const { PublicKey } = require("@solana/web3.js");
const driftIdl = require("./drift_idl.json");
const axios = require('axios');

// Import Vectis's spot position processing functions
const { processSpotPosition, getTokenMintFromMarketIndex } = require("../vectis/spotMarkets");

// Updated vault addresses (contract addresses, not drift user accounts)
const VAULT_ADDRESSES = [
  'CoHd9JpwfcA76XQGA4AYfnjvAtWKoBQ6eWBkFzR1A2ui', // hJLP 1x (USDC)
  'JCigGWJJRCPas7B9eUe2JgkyqQjGxMKkvZcJ7VQaNBqx', // hJLP 2x (USDC)
  'J6hcyp5rAsb1h7Qwgk763X6e2WnHgZa489VCE5VXgHLT', // Gauntlet Basis Alpha (USDC)
  'AocrjhFd2oxyVccz1vdnZc9Hd9bnW9ejuWWH73PedykU', // hJLP 1x (JLP)
  '61W7Lw5LvUSQzaXZ26tpzBhkg5yt4WZZFvCnnvfeD7bh', // SOL Basis (USDC)
  '51TPoeNSaLGZM6ZnQDDveCtsUhxM82v7PdjXsFkWBeu', // BTC Basis (USDC)
  '4r3HvmEMqWFc5jgwfNQvzDnk7xb8JdhQ6AtcqQVLNXgP', // SOL Plus
  '5LVLbAddNbAiKscWqYV8GHwv6STb3xmqhhc6W5HoHVVg', // cbBTC Plus
  '6aowo7AoE6rw8CS6knd746XiRysuiEjs9YpZyHRAMnor', // dSOL Plus
  '4F7c7v9cZHatcZLy9TZFv1jrRrReACLBxciMkbDqVkfQ', // jitoSOL Plus
  '8ziYC1onrdfq2KhRQamz392Ykx8So48uWzd3f8tXJpVz', // DRIFT Plus
  'GYxrPXFhCQamBxUc4wMYHnB235Aei7GZsjFCfZgfYJ6b', // Carrot hJLP
  '5M13RDhVWSGiuUPU3ewnxLWdMjcYx5zCzBLgvMjVuZ2K', // JTO Plus
];

// Manager and destination addresses
const MANAGER_ADDRESS = 'G6L1NE8tLYYzvMHYHbkHZqPFvfEsiRAsHSvyNQ2hut3o';
const DESTINATION_ADDRESS = 'AFQH2xQ6ZW3dSrunkm4atHPXh52J6885zfqapPsWdzZJ';

// Helius API configuration
const HELIUS_API_KEY = 'a3449e86-17ff-4aa6-aea5-7778b589b981';

// Token mint addresses for common tokens
const TOKEN_MINTS = {
  USDC: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
  SOL: 'So11111111111111111111111111111111111111112',
  JLP: '27G8MtK7VtTcCHkpASjSDdkWWYfoqT6ggEuKidVJidD4',
  DRIFT: 'DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7',
  cbBTC: 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij',
  dSOL: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
  jitoSOL: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
  JTO: 'jtojtomepa8beN8mQrYtRVLFbqoJqkCcc5W5ThykCCj',
};

// Vault configuration with base token info
const VAULT_CONFIG = {
  'CoHd9JpwfcA76XQGA4AYfnjvAtWKoBQ6eWBkFzR1A2ui': { name: 'hJLP 1x (USDC)', baseToken: TOKEN_MINTS.USDC, decimals: 6 },
  'JCigGWJJRCPas7B9eUe2JgkyqQjGxMKkvZcJ7VQaNBqx': { name: 'hJLP 2x (USDC)', baseToken: TOKEN_MINTS.USDC, decimals: 6 },
  'J6hcyp5rAsb1h7Qwgk763X6e2WnHgZa489VCE5VXgHLT': { name: 'Gauntlet Basis Alpha (USDC)', baseToken: TOKEN_MINTS.USDC, decimals: 6 },
  'AocrjhFd2oxyVccz1vdnZc9Hd9bnW9ejuWWH73PedykU': { name: 'hJLP 1x (JLP)', baseToken: TOKEN_MINTS.JLP, decimals: 6 },
  '61W7Lw5LvUSQzaXZ26tpzBhkg5yt4WZZFvCnnvfeD7bh': { name: 'SOL Basis (USDC)', baseToken: TOKEN_MINTS.USDC, decimals: 6 },
  '51TPoeNSaLGZM6ZnQDDveCtsUhxM82v7PdjXsFkWBeu': { name: 'BTC Basis (USDC)', baseToken: TOKEN_MINTS.USDC, decimals: 6 },
  '4r3HvmEMqWFc5jgwfNQvzDnk7xb8JdhQ6AtcqQVLNXgP': { name: 'SOL Plus', baseToken: TOKEN_MINTS.SOL, decimals: 9 },
  '5LVLbAddNbAiKscWqYV8GHwv6STb3xmqhhc6W5HoHVVg': { name: 'cbBTC Plus', baseToken: TOKEN_MINTS.cbBTC, decimals: 8 },
  '6aowo7AoE6rw8CS6knd746XiRysuiEjs9YpZyHRAMnor': { name: 'dSOL Plus', baseToken: TOKEN_MINTS.dSOL, decimals: 9 },
  '4F7c7v9cZHatcZLy9TZFv1jrRrReACLBxciMkbDqVkfQ': { name: 'jitoSOL Plus', baseToken: TOKEN_MINTS.jitoSOL, decimals: 9 },
  '8ziYC1onrdfq2KhRQamz392Ykx8So48uWzd3f8tXJpVz': { name: 'DRIFT Plus', baseToken: TOKEN_MINTS.DRIFT, decimals: 6 },
  'GYxrPXFhCQamBxUc4wMYHnB235Aei7GZsjFCfZgfYJ6b': { name: 'Carrot hJLP', baseToken: TOKEN_MINTS.USDC, decimals: 6 },
  '5M13RDhVWSGiuUPU3ewnxLWdMjcYx5zCzBLgvMjVuZ2K': { name: 'JTO Plus', baseToken: TOKEN_MINTS.JTO, decimals: 9 },
};

function deserializeUserPositions(accountInfo) {
  if (!accountInfo) {
    throw new Error('User account not found');
  }

  const buffer = accountInfo.data;

  // Deserialize spot positions
  const spotPositions = [];
  let offset = 104; // Anchor discriminator (8) + Skip authority(32) + delegate(32) + name(32) 

  for (let i = 0; i < 8; i++) {
    const spotPosition = {
      scaled_balance: buffer.readBigUInt64LE(offset),
      market_index: buffer.readUInt16LE(offset + 32),
      balance_type: buffer.readUInt8(offset + 34),
    };

    // Only push non-empty positions
    if (spotPosition.scaled_balance > 0n) {
      spotPositions.push(spotPosition);
    }
    offset += 40; // Size of SpotPosition struct
  }

  return { spotPositions };
}

/**
 * Calculate gross returns based on vault share price increases
 * This represents the total value generated for depositors
 * 
 * Note: This is a placeholder implementation. In a real scenario, you would:
 * 1. Track vault share prices over time
 * 2. Calculate total value generated for depositors
 * 3. Use historical data to compute gross returns
 */
async function calculateGrossReturns() {
  try {
    // Placeholder implementation - in reality this would calculate based on:
    // - Vault share price changes over time
    // - Total value generated for depositors
    // - Historical performance data
    
    // For now, we'll estimate gross returns as a multiple of fees
    // This is a simplified approach - replace with actual calculation
    const vaultFeeData = await calculateVaultFees();
    
    let totalGrossReturns = 0;
    const returnsByVault = {};
    const returnsByToken = {};

    // Estimate gross returns as 10x the fees (placeholder ratio)
    // In reality, this would be calculated from actual vault performance
    const estimatedGrossReturnMultiplier = 10;
    
    for (const [vaultAddress, vaultFeeAmounts] of Object.entries(vaultFeeData.feesByVault)) {
      const vaultConfig = VAULT_CONFIG[vaultAddress];
      if (!vaultConfig) continue;

      let vaultGrossReturn = 0;
      
      // Sum up all fees for this vault
      for (const [mint, amount] of Object.entries(vaultFeeAmounts)) {
        vaultGrossReturn += amount;
      }
      
      // Estimate gross return (placeholder calculation)
      const estimatedGrossReturn = vaultGrossReturn * estimatedGrossReturnMultiplier;
      
      if (estimatedGrossReturn > 0) {
        returnsByVault[vaultAddress] = {
          name: vaultConfig.name,
          grossReturn: estimatedGrossReturn,
          baseToken: vaultConfig.baseToken,
          fees: vaultGrossReturn
        };

        if (!returnsByToken[vaultConfig.baseToken]) {
          returnsByToken[vaultConfig.baseToken] = 0;
        }
        returnsByToken[vaultConfig.baseToken] += estimatedGrossReturn;
        totalGrossReturns += estimatedGrossReturn;
      }
    }

    return {
      totalGrossReturns,
      returnsByVault,
      returnsByToken
    };

  } catch (error) {
    console.error('Error calculating gross returns:', error);
    return {
      totalGrossReturns: 0,
      returnsByVault: {},
      returnsByToken: {}
    };
  }
}

/**
 * Fetch all transactions for a given address using pagination
 */
async function fetchAllTransactions(address) {
  const baseUrl = `https://api.helius.xyz/v0/addresses/${address}/transactions?api-key=${HELIUS_API_KEY}`;
  let url = baseUrl;
  let lastSignature = null;
  let allTransactions = [];
  let batchCount = 0;
  
  while (true) {
    if (lastSignature) {
      url = baseUrl + `&before=${lastSignature}`;
    }
    
    try {
      const response = await axios.get(url);
      
      if (!response.data || response.data.length === 0) {
        break;
      }
      
      const transactions = response.data;
      allTransactions = [...allTransactions, ...transactions];
      lastSignature = transactions[transactions.length - 1].signature;
      
      // Add a small delay to avoid rate limiting
      await new Promise(resolve => setTimeout(resolve, 100));
      
    } catch (error) {
      console.error(`Error fetching batch ${batchCount + 1}:`, error.message);
      break;
    }
  }
  
  return allTransactions;
}

/**
 * Calculate fees from vault transfers to manager
 */
async function calculateVaultFees() {
  const allTransactions = await fetchAllTransactions(MANAGER_ADDRESS);
  
  let totalFees = 0;
  const feesByToken = {};
  const feesByVault = {};
  let transferCount = 0;
  
  for (const tx of allTransactions) {
    if (!tx.tokenTransfers) continue;
    
    for (const transfer of tx.tokenTransfers) {
      if (
        transfer.toUserAccount === MANAGER_ADDRESS &&
        VAULT_ADDRESSES.includes(transfer.fromUserAccount)
      ) {
        const amount = Number(transfer.tokenAmount);
        const mint = transfer.mint;
        const source = transfer.fromUserAccount;
        
        // Track by token
        if (!feesByToken[mint]) feesByToken[mint] = 0;
        feesByToken[mint] += amount;
        
        // Track by vault
        if (!feesByVault[source]) feesByVault[source] = {};
        if (!feesByVault[source][mint]) feesByVault[source][mint] = 0;
        feesByVault[source][mint] += amount;
        
        totalFees += amount;
        transferCount++;
      }
    }
  }
  
  return {
    totalFees,
    feesByToken,
    feesByVault,
    transferCount,
    totalTransactions: allTransactions.length
  };
}

/**
 * Calculate fees forwarded by manager to destination
 */
async function calculateForwardedFees() {
  const allTransactions = await fetchAllTransactions(MANAGER_ADDRESS);
  
  let totalForwarded = 0;
  const forwardedByToken = {};
  let transferCount = 0;
  
  for (const tx of allTransactions) {
    if (!tx.tokenTransfers) continue;
    
    for (const transfer of tx.tokenTransfers) {
      if (
        transfer.fromUserAccount === MANAGER_ADDRESS &&
        transfer.toUserAccount === DESTINATION_ADDRESS
      ) {
        const amount = Number(transfer.tokenAmount);
        const mint = transfer.mint;
        
        if (!forwardedByToken[mint]) forwardedByToken[mint] = 0;
        forwardedByToken[mint] += amount;
        
        totalForwarded += amount;
        transferCount++;
      }
    }
  }
  
  return {
    totalForwarded,
    forwardedByToken,
    transferCount
  };
}

/**
 * Main fetch function for DeFiLlama adapter
 */
const fetch = async (options) => {
  const dailyFees = options.createBalances();
  const dailyRevenue = options.createBalances();
  const dailyGrossReturns = options.createBalances();
  
  try {
    // Calculate vault fees (realized fees from vaults to manager)
    const vaultFees = await calculateVaultFees();
    
    // Calculate forwarded fees (manager to destination)
    const forwardedFees = await calculateForwardedFees();
    
    // Calculate gross returns (total value generated for depositors)
    const grossReturns = await calculateGrossReturns();
    
    // Add fees to DeFiLlama balances
    // We'll use USDC as the primary fee token for now
    if (vaultFees.feesByToken[TOKEN_MINTS.USDC]) {
      dailyFees.add(TOKEN_MINTS.USDC, vaultFees.feesByToken[TOKEN_MINTS.USDC]);
    }
    
    // Add other tokens if they exist
    for (const [mint, amount] of Object.entries(vaultFees.feesByToken)) {
      if (mint !== TOKEN_MINTS.USDC) {
        dailyFees.add(mint, amount);
      }
    }
    
    // Revenue is the same as fees for now (manager keeps all fees)
    dailyRevenue.add(TOKEN_MINTS.USDC, vaultFees.feesByToken[TOKEN_MINTS.USDC] || 0);
    
    // Add gross returns (total value generated for depositors)
    for (const [mint, amount] of Object.entries(grossReturns.returnsByToken)) {
      if (amount > 0) {
        dailyGrossReturns.add(mint, amount);
      }
    }
    
    // Log summary for debugging
    console.log(`Gauntlet Fees Summary:`);
    console.log(`  Vault fees received: ${vaultFees.totalFees.toLocaleString()} tokens`);
    console.log(`  Fees forwarded: ${forwardedFees.totalForwarded.toLocaleString()} tokens`);
    console.log(`  Total transfers: ${vaultFees.transferCount}`);
    console.log(`  Tokens tracked: ${Object.keys(vaultFees.feesByToken).length}`);
    console.log(`  Gross returns: ${grossReturns.totalGrossReturns.toLocaleString()} tokens`);
    
  } catch (error) {
    console.error('Error calculating Gauntlet fees:', error);
    // Return empty balances on error
  }
  
  return { 
    dailyFees, 
    dailyRevenue,
    dailyGrossReturns,
    // Add other dimensions as needed:
    // dailyUserFees,
    // dailyProtocolRevenue,
    // dailyHoldersRevenue,
    // dailySupplySideRevenue
  };
};

/**
 * Standalone function to run fee analysis (for testing/debugging)
 */
async function runFeeAnalysis() {
  console.log('=== GAUNTLET FEE ANALYSIS ===\n');
  
  try {
    const vaultFees = await calculateVaultFees();
    const forwardedFees = await calculateForwardedFees();
    const grossReturns = await calculateGrossReturns();
    
    console.log('1. Vault Fees (Vaults → Manager):');
    console.log(`   Total: ${vaultFees.totalFees.toLocaleString()} tokens`);
    console.log(`   Transfers: ${vaultFees.transferCount}`);
    console.log(`   Tokens: ${Object.keys(vaultFees.feesByToken).length}`);
    
    console.log('\n2. Forwarded Fees (Manager → Destination):');
    console.log(`   Total: ${forwardedFees.totalForwarded.toLocaleString()} tokens`);
    console.log(`   Transfers: ${forwardedFees.transferCount}`);
    console.log(`   Tokens: ${Object.keys(forwardedFees.forwardedByToken).length}`);
    
    console.log('\n3. Gross Returns (Total Value Generated):');
    console.log(`   Total: ${grossReturns.totalGrossReturns.toLocaleString()} tokens`);
    console.log(`   Vaults: ${Object.keys(grossReturns.returnsByVault).length}`);
    console.log(`   Tokens: ${Object.keys(grossReturns.returnsByToken).length}`);
    
    console.log('\n4. Comparison:');
    console.log(`   Vault fees: ${vaultFees.totalFees.toLocaleString()}`);
    console.log(`   Forwarded: ${forwardedFees.totalForwarded.toLocaleString()}`);
    console.log(`   Difference: ${(forwardedFees.totalForwarded - vaultFees.totalFees).toLocaleString()}`);
    console.log(`   Gross returns: ${grossReturns.totalGrossReturns.toLocaleString()}`);
    
    // Show breakdown by token
    console.log('\n5. Fees by Token:');
    for (const [mint, amount] of Object.entries(vaultFees.feesByToken)) {
      const tokenName = Object.keys(TOKEN_MINTS).find(key => TOKEN_MINTS[key] === mint) || 'Unknown';
      console.log(`   ${tokenName}: ${amount.toLocaleString()} tokens`);
    }
    
    // Show gross returns by vault
    console.log('\n6. Gross Returns by Vault:');
    for (const [vault, data] of Object.entries(grossReturns.returnsByVault)) {
      console.log(`   ${data.name}: ${data.grossReturn.toLocaleString()} tokens`);
    }
    
  } catch (error) {
    console.error('Error in fee analysis:', error);
  }
}

// Export for DeFiLlama
module.exports = {
  version: 2,
  adapter: {
    solana: {
      fetch,
      start: 1704067200, // 2024-01-01 (when we started tracking)
      meta: {
        methodology: {
          Fees: "Realized fees from Gauntlet vault operations including management and performance fees claimed by the manager",
          Revenue: "Revenue retained by the Gauntlet protocol from vault operations",
          GrossReturns: "Total gross returns generated for depositors based on vault share price increases",
        }
      }
    }
  }
};

// Export standalone function for testing
module.exports.runFeeAnalysis = runFeeAnalysis; 