use anchor_lang::prelude::*;

declare_id!("Cr8rBot1111111111111111111111111111111111");

#[program]
pub mod creatorbot_anchor {
    use super::*;

    pub fn initialize_campaign(
        ctx: Context<InitializeCampaign>,
        reward_usdc: u64,
        min_followers: u64,
    ) -> Result<()> {
        let campaign = &mut ctx.accounts.campaign;
        campaign.brand = ctx.accounts.brand.key();
        campaign.reward_usdc = reward_usdc;
        campaign.min_followers = min_followers;
        campaign.total_budget_sol = 0;
        campaign.total_disbursed_sol = 0;
        campaign.oracle = ctx.accounts.oracle.key();
        campaign.bump = *ctx.bumps.get("campaign").unwrap();
        Ok(())
    }

    pub fn deposit_funds(ctx: Context<DepositFunds>, amount_sol: u64) -> Result<()> {
        let ix = anchor_lang::solana_program::system_instruction::transfer(
            &ctx.accounts.brand.key(),
            &ctx.accounts.campaign.key(),
            amount_sol,
        );
        anchor_lang::solana_program::program::invoke(
            &ix,
            &[
                ctx.accounts.brand.to_account_info(),
                ctx.accounts.campaign.to_account_info(),
            ],
        )?;

        let campaign = &mut ctx.accounts.campaign;
        campaign.total_budget_sol = campaign
            .total_budget_sol
            .checked_add(amount_sol)
            .ok_or(ErrorCode::MathOverflow)?;
        Ok(())
    }

    pub fn validate_completion(_ctx: Context<ValidateCompletion>) -> Result<()> {
        // Placeholder: backend oracle may store off-chain completion state
        Ok(())
    }

    pub fn disburse_reward(
        ctx: Context<DisburseReward>,
        reward_lamports: u64,
    ) -> Result<()> {
        // Oracle must sign the transaction.
        require!(ctx.accounts.oracle.is_signer, ErrorCode::Unauthorized);

        let campaign = &mut ctx.accounts.campaign;

        // TODO: integrate Pyth price feed on-chain to compute reward_lamports
        // from reward_usdc at the time of disbursement.

        let campaign_balance = ctx.accounts.campaign.to_account_info().lamports();
        require!(campaign_balance >= reward_lamports, ErrorCode::InsufficientFunds);

        **ctx.accounts.campaign.to_account_info().try_borrow_mut_lamports()? -= reward_lamports;
        **ctx.accounts.user.to_account_info().try_borrow_mut_lamports()? += reward_lamports;

        campaign.total_disbursed_sol = campaign
            .total_disbursed_sol
            .checked_add(reward_lamports)
            .ok_or(ErrorCode::MathOverflow)?;

        Ok(())
    }

    pub fn emergency_refund(ctx: Context<EmergencyRefund>, amount_sol: u64) -> Result<()> {
        // TODO: enforce 24h timelock. For MVP, allow immediate refund.
        require!(ctx.accounts.brand.is_signer, ErrorCode::Unauthorized);

        let campaign_balance = ctx.accounts.campaign.to_account_info().lamports();
        require!(campaign_balance >= amount_sol, ErrorCode::InsufficientFunds);

        **ctx.accounts.campaign.to_account_info().try_borrow_mut_lamports()? -= amount_sol;
        **ctx.accounts.brand.to_account_info().try_borrow_mut_lamports()? += amount_sol;

        Ok(())
    }
}

#[derive(Accounts)]
pub struct InitializeCampaign<'info> {
    #[account(mut)]
    pub brand: Signer<'info>,
    /// CHECK: backend oracle
    pub oracle: UncheckedAccount<'info>,
    #[account(
        init,
        payer = brand,
        space = 8 + Campaign::INIT_SPACE,
        seeds = [b"campaign", brand.key().as_ref()],
        bump
    )]
    pub campaign: Account<'info, Campaign>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct DepositFunds<'info> {
    #[account(mut)]
    pub brand: Signer<'info>,
    #[account(mut, seeds = [b"campaign", brand.key().as_ref()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct ValidateCompletion<'info> {
    /// CHECK: backend oracle signer
    pub oracle: Signer<'info>,
    #[account(seeds = [b"campaign", campaign.brand.as_ref()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
}

#[derive(Accounts)]
pub struct DisburseReward<'info> {
    /// CHECK: backend oracle signer
    pub oracle: Signer<'info>,
    #[account(mut, seeds = [b"campaign", campaign.brand.as_ref()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
    /// CHECK: recipient wallet
    #[account(mut)]
    pub user: UncheckedAccount<'info>,
}

#[derive(Accounts)]
pub struct EmergencyRefund<'info> {
    #[account(mut)]
    pub brand: Signer<'info>,
    #[account(mut, seeds = [b"campaign", brand.key().as_ref()], bump = campaign.bump)]
    pub campaign: Account<'info, Campaign>,
}

#[account]
#[derive(InitSpace)]
pub struct Campaign {
    pub brand: Pubkey,
    pub oracle: Pubkey,
    pub reward_usdc: u64,
    pub min_followers: u64,
    pub total_budget_sol: u64,
    pub total_disbursed_sol: u64,
    pub bump: u8,
}

#[error_code]
pub enum ErrorCode {
    #[msg("Math overflow")]
    MathOverflow,
    #[msg("Unauthorized")]
    Unauthorized,
    #[msg("Insufficient funds")]
    InsufficientFunds,
}
