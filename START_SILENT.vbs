Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)

' Run the batch file completely hidden in the background (0 = hide window)
WshShell.Run "cmd /c START_CHRONO_ANIME.bat", 0, False
