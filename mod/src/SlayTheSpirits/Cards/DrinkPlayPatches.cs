using HarmonyLib;
using MegaCrit.Sts2.Core.Combat;
using MegaCrit.Sts2.Core.Combat.History;
using MegaCrit.Sts2.Core.Entities.Cards;
using MegaCrit.Sts2.Core.Entities.Creatures;
using MegaCrit.Sts2.Core.Hooks;
using MegaCrit.Sts2.Core.Models;
using SpireKit.Patching;

namespace SlayTheSpirits.Cards;

// A drink is a status card that auto-plays, so the game treats it as a card play. These patches keep it from counting
// as one: nothing can stop it (Velvet Choker, Normality, Sloth would exhaust it unplayed, so no drink), nothing can
// replay it (Echo Form, Burst would pour a second drink), and it isn't in the combat history (so it doesn't use up
// a player's card plays for the turn, or Echo Form's first card).

/// <summary>Drinks are always played, whatever limits a player's card plays.</summary>
[HarmonyPatch(typeof(Hook), nameof(Hook.ShouldPlay))]
[SpireFeature("cards.drinks.alwaysPlay")]
internal static class DrinkShouldPlayPatch
{
    private static bool Prefix(CardModel card, out AbstractModel? preventer, ref bool __result)
    {
        preventer = null;
        if (card is not SpiritsDrinkCard)
        {
            return true;
        }

        __result = true;
        return false;
    }
}

/// <summary>Drinks are played once: Echo Form and the like don't pour a second one.</summary>
[HarmonyPatch(typeof(Hook), nameof(Hook.ModifyCardPlayCount))]
[SpireFeature("cards.drinks.playOnce")]
internal static class DrinkPlayCountPatch
{
    private static bool Prefix(CardModel card, int playCount, out List<AbstractModel> modifyingModels, ref int __result)
    {
        modifyingModels = [];
        if (card is not SpiritsDrinkCard)
        {
            return true;
        }

        __result = playCount;
        return false;
    }
}

/// <summary>Drinks stay out of the combat history's card plays, which "cards played this turn" counts read.</summary>
[HarmonyPatch(typeof(CombatHistory))]
[SpireFeature("cards.drinks.history")]
internal static class DrinkHistoryPatch
{
    [HarmonyPrefix]
    [HarmonyPatch(nameof(CombatHistory.CardPlayStarted))]
    private static bool Started(CardPlay cardPlay) => cardPlay.Card is not SpiritsDrinkCard;

    [HarmonyPrefix]
    [HarmonyPatch(nameof(CombatHistory.CardPlayFinished))]
    private static bool Finished(CardPlay cardPlay) => cardPlay.Card is not SpiritsDrinkCard;
}

/// <summary>
/// Beer Goggles: while it's in your hand, an attack aimed at one enemy goes to a random one instead. Picked once per
/// play, as the play starts, which every peer runs in the same order, so the combat targets RNG stays in lockstep.
/// </summary>
[HarmonyPatch(typeof(CardModel), nameof(CardModel.OnPlayWrapper))]
[SpireFeature("cards.beerGoggles")]
internal static class BeerGogglesRetargetPatch
{
    private static void Prefix(CardModel __instance, ref Creature? target)
    {
        if (target is not { IsPlayer: false } || __instance.Type != CardType.Attack || __instance.TargetType != TargetType.AnyEnemy
            || __instance.CombatState is not { } combat
            || !PileType.Hand.GetPile(__instance.Owner).Cards.OfType<SpiritsBeerGoggles>().Any())
        {
            return;
        }

        var enemies = combat.HittableEnemies.ToList();
        if (enemies.Count > 1 && __instance.Owner.RunState.Rng.CombatTargets.NextItem(enemies) is { } random)
        {
            target = random;
        }
    }
}
