(function() {
    if (typeof ChatMessageEvents == "undefined" ||
        !ChatMessageEvents.ClientChat ||
        !ChatMessageEvents.ClientChat.prototype) {
        warn("HelixusLobbyBalancer: Setup chat color hook is unavailable.");
        return;
    }

    var markers = {
        green: "\u2063\u200B\u2063",
        orange: "\u2063\u200B\u2062",
        red: "\u2063\u200B\u2061",
        command: "\u2063\u200B\u2064"
    };
    var originalOnClientChat = ChatMessageEvents.ClientChat.prototype.onClientChat;

    ChatMessageEvents.ClientChat.prototype.onClientChat = function(message) {
        if (!message || typeof message.text != "string")
            return originalOnClientChat.call(this, message);

        var messageMarker = null;
        var color = null;
        if (message.text.indexOf(markers.command) === 0) {
            messageMarker = markers.command;
            color = "219 0 0";
        } else if (message.text.indexOf(markers.red) === 0) {
            messageMarker = markers.red;
            color = "219 0 0";
        } else if (message.text.indexOf(markers.orange) === 0) {
            messageMarker = markers.orange;
            color = "255 127 0";
        } else if (message.text.indexOf(markers.green) === 0) {
            messageMarker = markers.green;
            color = "0 219 0";
        } else
            return originalOnClientChat.call(this, message);

        var cleanText = message.text.substr(messageMarker.length);
        var formattedMessage = setStringTags(
            escapeText(cleanText),
            { "color": color });

        // Bot messages intentionally omit the sender name (the host).
        this.chatMessagesPanel.addText(formattedMessage);
    };
})();
