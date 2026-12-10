(function() {
    if (typeof ChatMessageEvents == "undefined" ||
        !ChatMessageEvents.System ||
        !ChatMessageEvents.System.prototype)
        return;

    var originalOnClientKicked = ChatMessageEvents.System.prototype.onClientKicked;
    if (typeof originalOnClientKicked != "function")
        return;

    ChatMessageEvents.System.prototype.onClientKicked = function(banned, message)
    {
        var originalFormat = this.systemMessageFormat;
        if (!originalFormat || typeof originalFormat.format != "function")
            return originalOnClientKicked.call(this, banned, message);

        var redFormat = Object.create(originalFormat);
        redFormat.args = {};
        if (originalFormat.args)
            for (var key in originalFormat.args)
                if (Object.prototype.hasOwnProperty.call(originalFormat.args, key))
                    redFormat.args[key] = originalFormat.args[key];

        var redSystemTags = {};
        if (originalFormat.SystemTags)
            for (var systemTag in originalFormat.SystemTags)
                if (Object.prototype.hasOwnProperty.call(originalFormat.SystemTags, systemTag))
                    redSystemTags[systemTag] = originalFormat.SystemTags[systemTag];
        redSystemTags.color = "219 0 0";

        if (originalFormat.System !== undefined)
            redFormat.args.system = setStringTags(originalFormat.System, redSystemTags);

        var redMessageTags = {};
        if (originalFormat.MessageTags)
            for (var messageTag in originalFormat.MessageTags)
                if (Object.prototype.hasOwnProperty.call(originalFormat.MessageTags, messageTag))
                    redMessageTags[messageTag] = originalFormat.MessageTags[messageTag];
        redMessageTags.color = "219 0 0";
        redFormat.MessageTags = redMessageTags;

        this.systemMessageFormat = redFormat;
        try
        {
            return originalOnClientKicked.call(this, banned, message);
        }
        finally
        {
            this.systemMessageFormat = originalFormat;
        }
    };
})();
