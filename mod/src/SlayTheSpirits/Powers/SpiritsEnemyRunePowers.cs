using MegaCrit.Sts2.Core.Commands;
using MegaCrit.Sts2.Core.Commands.Builders;
using MegaCrit.Sts2.Core.Entities.Creatures;
using MegaCrit.Sts2.Core.Entities.Powers;
using MegaCrit.Sts2.Core.GameActions.Multiplayer;
using MegaCrit.Sts2.Core.HoverTips;
using MegaCrit.Sts2.Core.Models;
using MegaCrit.Sts2.Core.Models.Powers;
using MegaCrit.Sts2.Core.ValueProps;
using SlayTheSpirits.Engine;
using SlayTheSpirits.Game;
using SlayTheSpirits.Party;
using SlayTheSpirits.Penalties;
using SlayTheSpirits.Presentation;
using SlayTheSpirits.Rules;
using SpireKit.Content;

namespace SlayTheSpirits.Powers;

/// <summary>
/// Base for the powers behind enemy Tavern runes: ARAM: Mayhem gives one to every enemy at the start of each combat,
/// with the act's amount (registered in <see cref="SlayTheSpiritsMod"/>; shown as <c>Relics.SpiritsEnemyRune</c>).
/// </summary>
/// <remarks>
/// Every effect runs in lockstep on each peer: drinks arrive through the drinking game's delivery, and the game's own
/// hooks (attacks, deaths) are simulated everywhere. The Sips they hand out go through the drinking game like any
/// other, so player Tavern runes and cards react to them.
/// </remarks>
public abstract class SpiritsEnemyRunePower : SpirePower
{
    public override PowerType Type => PowerType.Buff;

    public override PowerStackType StackType => PowerStackType.Counter;

    /// <summary>
    /// Hands each of <paramref name="players"/> <see cref="PowerModel.Amount"/> Sips, as this power. Does nothing
    /// outside a run or with the drinking game off.
    /// </summary>
    protected async Task SipAsync(PlayerChoiceContext? choiceContext, TargetKind target, IEnumerable<PlayerId?> players)
    {
        if (SlayTheSpiritsMod.Game is not { } game)
        {
            return;
        }

        var cause = new PenaltyCause(Id.ToString(), GameTriggers.Text(Title));
        foreach (var player in players)
        {
            await game.PenalizeAsync(new PenaltyRequest(new Penalty(PenaltyKind.Sip, Amount), target, player, null, cause), choiceContext);
        }
    }
}

/// <summary>Velvet Rope: whenever a player drinks during combat, its owner gains Amount Block (per drink).</summary>
public sealed class SpiritsVelvetRopePower : SpiritsEnemyRunePower, ISpiritsDrinkListener
{
    protected override IEnumerable<IHoverTip> ExtraHoverTips => [HoverTipFactory.Static(StaticHoverTip.Block)];

    public async Task AfterDrinkAsync(PenaltyAssignment drink, bool mine, PlayerChoiceContext choiceContext)
    {
        if (Owner.IsAlive)
        {
            Flash();
            await CreatureCmd.GainBlock(Owner, Amount * drink.Penalty.Count, ValueProp.Unpowered, null);
        }
    }
}

/// <summary>Dutch Courage: whenever a player drinks during combat, its owner gains Amount Strength (per drink).</summary>
public sealed class SpiritsDutchCouragePower : SpiritsEnemyRunePower, ISpiritsDrinkListener
{
    protected override IEnumerable<IHoverTip> ExtraHoverTips => [HoverTipFactory.FromPower<StrengthPower>()];

    public async Task AfterDrinkAsync(PenaltyAssignment drink, bool mine, PlayerChoiceContext choiceContext)
    {
        if (Owner.IsAlive)
        {
            Flash();
            await PowerCmd.Apply<StrengthPower>(choiceContext, Owner, Amount * drink.Penalty.Count, Owner, null);
        }
    }
}

/// <summary>
/// One for the Fallen: when its owner dies, a random player takes Amount Sips. A death that's prevented (a boss changing
/// phase) doesn't count.
/// </summary>
public sealed class SpiritsOneForTheFallenPower : SpiritsEnemyRunePower
{
    protected override IEnumerable<IHoverTip> ExtraHoverTips => SpiritsTips.ForPenalties([PenaltyKind.Sip]);

    public override async Task AfterDeath(PlayerChoiceContext choiceContext, Creature creature, CardModel? source, bool wasRemovalPrevented, float deathAnimLength)
    {
        if (creature == Owner && !wasRemovalPrevented)
        {
            Flash();
            await SipAsync(choiceContext, TargetKind.RandomPlayer, [null]);
        }
    }
}

/// <summary>
/// Mean Drunk: whenever its owner's attack deals unblocked damage to a player, that player takes Amount Sips (once
/// per attack, however many hits got through).
/// </summary>
public sealed class SpiritsMeanDrunkPower : SpiritsEnemyRunePower
{
    protected override IEnumerable<IHoverTip> ExtraHoverTips => SpiritsTips.ForPenalties([PenaltyKind.Sip]);

    public override async Task AfterAttack(PlayerChoiceContext choiceContext, AttackCommand command)
    {
        if (command.Attacker != Owner || command.TargetSide == Owner.Side || !command.DamageProps.IsPoweredAttack())
        {
            return;
        }

        var hurt = command.Results
            .SelectMany(static hits => hits)
            .Where(static r => r.UnblockedDamage > 0 && r.Receiver.Player is not null)
            .Select(static r => r.Receiver.Player!)
            .Distinct()
            .ToList();
        if (hurt.Count == 0)
        {
            return;
        }

        Flash();
        await SipAsync(choiceContext, TargetKind.Subject, hurt.Select(static p => (PlayerId?)GameTriggers.Id(p)));
    }
}
