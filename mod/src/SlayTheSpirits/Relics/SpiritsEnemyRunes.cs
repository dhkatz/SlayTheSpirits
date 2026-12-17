using MegaCrit.Sts2.Core.Entities.Relics;
using SlayTheSpirits.Powers;
using SpireKit.Compat;
using SpireKit.Content;

namespace SlayTheSpirits.Relics;

/// <summary>
/// Base for enemy Tavern runes: enemy hexes for ARAM: Mayhem (0.10.2+), registered in <see cref="SlayTheSpiritsMod"/>
/// through <c>context.Hextech.AddEnemyHex</c>. This relic is only what ARAM shows (title, icon, text); nobody holds it.
/// Once rolled, every enemy gets the matching <see cref="SpiritsEnemyRunePower"/> each combat. ARAM rolls them under
/// the same rule as the players' Tavern runes (<see cref="SpiritsRune.IsOffered(MegaCrit.Sts2.Core.Runs.IRunState)"/>).
/// </summary>
/// <remarks>
/// ARAM's enemy hex screens read <c>&lt;stem&gt;.enemyDescription</c> (e.g. <c>spiritsVelvetRope.enemyDescription</c>)
/// from the <c>relics</c> table, with every act's number written out. Starter rarity, which ARAM requires: it joins
/// the shared relic pool for its model id, and nothing draws Starter relics at random.
/// </remarks>
public abstract class SpiritsEnemyRune : SpireRelic
{
    public sealed override RelicRarity Rarity => RelicRarity.Starter;

    /// <summary>The file name ARAM looks for (<c>spiritsVelvetRope.png</c>), so both games' screens show the same art.</summary>
    public sealed override string CustomIconPath => HextechRuneRegistry.IconPath(Id);
}

/// <summary>Silver. Whenever a player drinks during combat, enemies gain 3/5/7 Block.</summary>
public sealed class SpiritsVelvetRope : SpiritsEnemyRune;

/// <summary>Silver. When an enemy dies, a random player takes 1/1/2 Sips.</summary>
public sealed class SpiritsOneForTheFallen : SpiritsEnemyRune;

/// <summary>Gold. Whenever a player drinks during combat, enemies gain 1/1/2 Strength.</summary>
public sealed class SpiritsDutchCourage : SpiritsEnemyRune;

/// <summary>Prismatic. Whenever an enemy's attack deals unblocked damage to a player, that player takes 1/1/2 Sips.</summary>
public sealed class SpiritsMeanDrunk : SpiritsEnemyRune;
