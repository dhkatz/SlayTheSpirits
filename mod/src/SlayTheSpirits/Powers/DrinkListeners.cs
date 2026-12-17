using MegaCrit.Sts2.Core.Combat;
using MegaCrit.Sts2.Core.Entities.Creatures;
using MegaCrit.Sts2.Core.GameActions.Multiplayer;
using MegaCrit.Sts2.Core.Runs;
using SlayTheSpirits.Engine;

namespace SlayTheSpirits.Powers;

/// <summary>A power that reacts to drinks ("whenever you drink…").</summary>
public interface ISpiritsDrinkListener
{
    /// <summary>
    /// Someone drank (not Water), during combat. <paramref name="mine"/>: it was this power's owner (never, on an
    /// enemy). Runs inside the drinking game's delivery, in lockstep on every peer.
    /// </summary>
    Task AfterDrinkAsync(PenaltyAssignment drink, bool mine, PlayerChoiceContext choiceContext);
}

/// <summary>Tells every <see cref="ISpiritsDrinkListener"/> power about freshly delivered drinks.</summary>
internal static class DrinkListeners
{
    /// <summary>
    /// Players in seat order, then the living enemies in the combat's order (enemy Tavern runes); for each, their
    /// powers in the order they got them, then the drinks in order.
    /// </summary>
    public static async Task AfterDrinksAsync(IRunState run, IReadOnlyList<PenaltyAssignment> assignments, PlayerChoiceContext? choiceContext)
    {
        var drinks = assignments.Where(static a => a.Penalty.IsAlcoholic).ToList();
        if (drinks.Count == 0 || !CombatManager.Instance.IsInProgress)
        {
            return;
        }

        var context = choiceContext ?? new ThrowingPlayerChoiceContext();
        var combat = run.Players.Select(static p => p.Creature?.CombatState).FirstOrDefault(static c => c is not null);
        foreach (var player in run.Players.OrderBy(run.GetPlayerSlotIndex))
        {
            if (player.Creature is { IsAlive: true, CombatState: not null } creature)
            {
                await TellAsync(creature, drinks, player.NetId, context);
            }
        }

        foreach (var enemy in combat?.Enemies.Where(static e => e.IsAlive).ToList() ?? [])
        {
            await TellAsync(enemy, drinks, null, context);
        }
    }

    private static async Task TellAsync(Creature creature, List<PenaltyAssignment> drinks, ulong? playerId, PlayerChoiceContext context)
    {
        foreach (var listener in creature.Powers.OfType<ISpiritsDrinkListener>().ToList())
        {
            foreach (var drink in drinks)
            {
                await listener.AfterDrinkAsync(drink, drink.Player.Value == playerId, context);
            }
        }
    }
}
