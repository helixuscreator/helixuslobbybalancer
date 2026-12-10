/*
 * HelixusLobbyBalancer - in-game start greeting and victory-condition announcement.
 * The controller sends the greeting first, then the victory conditions.
 */
var g_HelixusLobbyBalancerSessionAnnouncementHandled = false;

function helixusLobbyBalancerReadVictorySetting(settings, names)
{
    if (!settings || typeof settings != "object")
        return undefined;

    for (var i = 0; i < names.length; ++i)
        if (settings[names[i]] !== undefined && settings[names[i]] !== null)
            return settings[names[i]];

    return undefined;
}

function helixusLobbyBalancerVictoryValue(value)
{
    if (value === undefined || value === null)
        return "";
    if (typeof value == "string" || typeof value == "number")
        return String(value);
    if (Array.isArray(value))
        return value.map(helixusLobbyBalancerVictoryValue).filter(Boolean).join(", ");
    if (typeof value == "object")
    {
        var keys = ["code", "id", "name", "value", "label"];
        for (var i = 0; i < keys.length; ++i)
            if (value[keys[i]] !== undefined && value[keys[i]] !== null)
                return helixusLobbyBalancerVictoryValue(value[keys[i]]);
        if (Array.isArray(value.conditions))
            return helixusLobbyBalancerVictoryValue(value.conditions);
        if (Array.isArray(value.values))
            return helixusLobbyBalancerVictoryValue(value.values);
        var active = [];
        for (var key in value)
            if (Object.prototype.hasOwnProperty.call(value, key) && (value[key] === true || value[key] === 1))
                active.push(key);
        return active.join(", ");
    }
    return "";
}

function helixusLobbyBalancerVictoryDuration(value)
{
    if (value === undefined || value === null || value === "")
        return "";
    var number = Number(value);
    return Number.isFinite(number) ? number + " min" : String(value);
}

function helixusLobbyBalancerBuildVictoryMessage()
{
    var attributes = null;
    if (typeof g_InitAttributes != "undefined" && g_InitAttributes)
        attributes = g_InitAttributes;
    else if (typeof g_GameAttributes != "undefined" && g_GameAttributes)
        attributes = g_GameAttributes;

    var settings = attributes && (attributes.settings || attributes.Settings || attributes);
    if (!settings)
        return "Victory conditions: Check the Objectives panel for this map.";

    var conditionsRaw = helixusLobbyBalancerReadVictorySetting(settings,
        ["VictoryConditions", "victoryConditions", "victoryCondition", "VictoryCondition"]);
    var conditions = [];

    if (Array.isArray(conditionsRaw))
        conditions = conditionsRaw.map(helixusLobbyBalancerVictoryValue).filter(Boolean);
    else
    {
        var asText = helixusLobbyBalancerVictoryValue(conditionsRaw);
        if (asText)
            conditions = asText.split(/[,;|]/).map(function(item) { return item.trim(); }).filter(Boolean);
    }

    if (!conditions.length)
        return "Victory conditions: Check the Objectives panel for this map.";

    var wonderDuration = helixusLobbyBalancerVictoryDuration(helixusLobbyBalancerReadVictorySetting(settings,
        ["WonderDuration", "wonderDuration", "wonderDurationMinutes"]));
    var relicDuration = helixusLobbyBalancerVictoryDuration(helixusLobbyBalancerReadVictorySetting(settings,
        ["RelicDuration", "relicDuration", "relicDurationMinutes"]));
    var relicCount = helixusLobbyBalancerVictoryValue(helixusLobbyBalancerReadVictorySetting(settings,
        ["RelicCount", "relicCount", "relicsRequired"]));
    var scoreLimit = helixusLobbyBalancerVictoryValue(helixusLobbyBalancerReadVictorySetting(settings,
        ["ScoreLimit", "VictoryScoreLimit", "scoreLimit", "victoryScoreLimit"]));
    var timeLimit = helixusLobbyBalancerVictoryDuration(helixusLobbyBalancerReadVictorySetting(settings,
        ["TimeLimit", "VictoryTimeLimit", "timeLimit", "victoryTimeLimit"]));

    var labels = [];
    for (var i = 0; i < conditions.length; ++i)
    {
        var id = String(conditions[i]).trim().toLowerCase().replace(/[ -]+/g, "_");
        var label;
        switch (id)
        {
        case "conquest":
            label = "Conquest";
            break;
        case "conquest_units":
            label = "Conquest (units)";
            break;
        case "conquest_structures":
            label = "Conquest (structures)";
            break;
        case "wonder":
        case "wonder_victory":
            label = "Wonder victory" + (wonderDuration ? " (" + wonderDuration + ")" : "");
            break;
        case "relic":
        case "relics":
        case "relic_victory":
            label = "Relic victory";
            var relicDetails = [];
            if (relicCount)
                relicDetails.push(relicCount + " relics required");
            if (relicDuration)
                relicDetails.push(relicDuration);
            if (relicDetails.length)
                label += " (" + relicDetails.join(", ") + ")";
            break;
        case "regicide":
            label = "Regicide";
            break;
        case "score":
        case "score_limit":
            label = "Score victory" + (scoreLimit ? " (target " + scoreLimit + ")" : "");
            break;
        case "time":
        case "time_limit":
            label = "Time limit" + (timeLimit ? " (" + timeLimit + ")" : "");
            break;
        case "endless":
        case "none":
        case "no_victory_conditions":
            label = "No victory conditions";
            break;
        default:
            label = id.replace(/_/g, " ").replace(/\b[a-z]/g, function(letter) { return letter.toUpperCase(); });
            break;
        }
        if (labels.indexOf(label) == -1)
            labels.push(label);
    }

    return "Victory conditions: " + labels.join("; ") + ".";
}

function helixusLobbyBalancerAnnounceGameStartMessages()
{
    try
    {
        var config = Engine.ReadJSONFile ? Engine.ReadJSONFile("moddata/helixuslobbybalancer.json") : null;
        if (config && config.announceVictoryConditionsInGame === false)
            return;

        if (typeof g_Chat == "undefined" || !g_Chat || typeof g_Chat.submitChat != "function")
        {
            warn("HelixusLobbyBalancer: In-game chat is unavailable; start messages were not announced.");
            return;
        }

        var messageMarker = "\u2063\u200B\u2063";
        g_Chat.submitChat(messageMarker + "Thank you for using HelixusLobbyBalancer.");

        // Send the victory conditions as a separate message after the greeting.
        setTimeout(function() {
            try
            {
                if (typeof g_Chat == "undefined" || !g_Chat || typeof g_Chat.submitChat != "function")
                {
                    warn("HelixusLobbyBalancer: In-game chat became unavailable before victory conditions were announced.");
                    return;
                }

                g_Chat.submitChat(messageMarker + helixusLobbyBalancerBuildVictoryMessage());
            }
            catch (e)
            {
                warn("HelixusLobbyBalancer: Could not announce victory conditions: " + (e && e.stack ? e.stack : e));
            }
        }, 1000);
    }
    catch (e)
    {
        warn("HelixusLobbyBalancer: Could not announce game start messages: " + (e && e.stack ? e.stack : e));
    }
}
var g_HelixusLobbyBalancerOriginalSessionInit = init;
init = function(initData, hotloadData)
{
    var result = g_HelixusLobbyBalancerOriginalSessionInit.apply(this, arguments);

    if (g_HelixusLobbyBalancerSessionAnnouncementHandled || hotloadData)
        return result;
    g_HelixusLobbyBalancerSessionAnnouncementHandled = true;

    // Only the host sends the public message, so players do not receive duplicates.
    if (typeof g_IsController != "undefined" && !g_IsController)
        return result;
    if (typeof g_IsReplay != "undefined" && g_IsReplay)
        return result;
    if (typeof g_HasRejoined != "undefined" && g_HasRejoined)
        return result;

    // Wait until the game session UI and its chat controller are fully initialized.
    setTimeout(helixusLobbyBalancerAnnounceGameStartMessages, 2500);
    return result;
};
