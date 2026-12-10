(function() {
    if (typeof ChatMessageFormatPlayer == "undefined" ||
        !ChatMessageFormatPlayer.prototype ||
        typeof ChatMessageFormatPlayer.prototype.parse != "function") {
        warn("HelixusLobbyBalancer: In-game chat color hook is unavailable.");
        return;
    }

    var marker = "\u2063\u200B\u2063";
    var originalParse = ChatMessageFormatPlayer.prototype.parse;

    ChatMessageFormatPlayer.prototype.parse = function(message) {
        if (!message || typeof message.text != "string" ||
            message.text.indexOf(marker) !== 0)
            return originalParse.call(this, message);

        var cleanMessage = {};
        for (var key in message)
            if (Object.prototype.hasOwnProperty.call(message, key))
                cleanMessage[key] = message[key];

        cleanMessage.text = cleanMessage.text.substr(marker.length);
        var formatted = originalParse.call(this, cleanMessage);
        if (!formatted || typeof formatted.text != "string")
            return formatted;

        // The original parser escapes the message text in-place.
        // Show only that text so the host's player name is not displayed.
        formatted.text = setStringTags(
            cleanMessage.text,
            { "color": "0 219 0" });

        return formatted;
    };
})();