; Windows installer. Installs per user, always to the same place, without administrator rights.
; Records live in Documents\Torqbook: neither an update nor an uninstall touches them.
Unicode true
!include MUI2.nsh
!include x64.nsh
!include WinVer.nsh
!include WordFunc.nsh
!include LogicLib.nsh

!define APP "Torqbook"
!define KEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\Torqbook"

Name "${APP}"
OutFile "out/Torqbook-Setup-${VERSION}.exe"
InstallDir "$LOCALAPPDATA\Programs\${APP}"
RequestExecutionLevel user
SetCompressor /SOLID lzma
SetCompressorDictSize 32
BrandingText "${APP} ${VERSION}"
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APP}"
VIAddVersionKey "FileDescription" "${APP} Setup"
VIAddVersionKey "CompanyName" "Emir Karatekin"
VIAddVersionKey "LegalCopyright" "Copyright (c) 2026 Emir Karatekin"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"

Var Installed

!define MUI_ICON "electron/icon.ico"
!define MUI_UNICON "electron/icon.ico"
!define MUI_WELCOMEPAGE_TITLE "${APP}"
!define MUI_WELCOMEPAGE_TEXT "$(WELCOME)"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\${APP}.exe"
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
; The first language is used when Windows runs in none of these.
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "Turkish"

LangString WELCOME ${LANG_ENGLISH} "Press Install to continue.$\r$\n$\r$\nIf Torqbook is already on this computer it is updated. Your records stay as they are."
LangString WELCOME ${LANG_GERMAN} "Klicke auf Installieren.$\r$\n$\r$\nIst Torqbook schon vorhanden, wird es aktualisiert. Deine Daten bleiben erhalten."
LangString WELCOME ${LANG_POLISH} "Kliknij Zainstaluj.$\r$\n$\r$\nJeśli Torqbook jest już na tym komputerze, zostanie zaktualizowany. Twoje dane pozostaną bez zmian."
LangString WELCOME ${LANG_RUSSIAN} "Нажмите «Установить».$\r$\n$\r$\nЕсли Torqbook уже установлен, он обновится. Ваши записи останутся на месте."
LangString WELCOME ${LANG_TURKISH} "Kur düğmesine bas.$\r$\n$\r$\nTorqbook zaten kuruluysa güncellenir. Kayıtların olduğu gibi kalır."
LangString RUNNING ${LANG_ENGLISH} "Torqbook is open. Save your work, close it, then try again."
LangString RUNNING ${LANG_GERMAN} "Torqbook ist geöffnet. Speichere deine Arbeit, schließe es und versuche es erneut."
LangString RUNNING ${LANG_POLISH} "Torqbook jest otwarty. Zapisz pracę, zamknij go i spróbuj ponownie."
LangString RUNNING ${LANG_RUSSIAN} "Torqbook открыт. Сохраните работу, закройте его и повторите."
LangString RUNNING ${LANG_TURKISH} "Torqbook açık. İşini kaydet, programı kapat, sonra tekrar dene."
LangString WINDOWS ${LANG_ENGLISH} "Torqbook needs 64-bit Windows 10 or 11."
LangString WINDOWS ${LANG_GERMAN} "Torqbook benötigt Windows 10 oder 11 (64 Bit)."
LangString WINDOWS ${LANG_POLISH} "Torqbook wymaga 64-bitowego systemu Windows 10 lub 11."
LangString WINDOWS ${LANG_RUSSIAN} "Для Torqbook нужна 64-разрядная Windows 10 или 11."
LangString WINDOWS ${LANG_TURKISH} "Torqbook için 64 bit Windows 10 veya 11 gerekir."
LangString NEWER ${LANG_ENGLISH} "A newer version ($Installed) is already installed. Nothing was changed."
LangString NEWER ${LANG_GERMAN} "Eine neuere Version ($Installed) ist bereits installiert. Es wurde nichts geändert."
LangString NEWER ${LANG_POLISH} "Nowsza wersja ($Installed) jest już zainstalowana. Nic nie zmieniono."
LangString NEWER ${LANG_RUSSIAN} "Уже установлена более новая версия ($Installed). Ничего не изменено."
LangString NEWER ${LANG_TURKISH} "Daha yeni bir sürüm ($Installed) zaten kurulu. Bir şey değiştirilmedi."
LangString FAILED ${LANG_ENGLISH} "The installation could not be completed. Check the free disk space, restart the computer and try again. Your records were not touched."
LangString FAILED ${LANG_GERMAN} "Die Installation wurde nicht abgeschlossen. Prüfe den freien Speicher, starte den Computer neu und versuche es erneut. Deine Daten sind unberührt."
LangString FAILED ${LANG_POLISH} "Instalacja nie została ukończona. Sprawdź wolne miejsce, uruchom ponownie komputer i spróbuj jeszcze raz. Twoje dane są nienaruszone."
LangString FAILED ${LANG_RUSSIAN} "Установка не завершена. Проверьте место на диске, перезагрузите компьютер и повторите. Ваши записи не затронуты."
LangString FAILED ${LANG_TURKISH} "Kurulum tamamlanamadı. Boş yeri kontrol et, bilgisayarı yeniden başlatıp tekrar dene. Kayıtlarına dokunulmadı."
LangString KEPT ${LANG_ENGLISH} "Torqbook was removed. Your records are still in Documents\Torqbook."
LangString KEPT ${LANG_GERMAN} "Torqbook wurde entfernt. Deine Daten liegen weiter unter Dokumente\Torqbook."
LangString KEPT ${LANG_POLISH} "Torqbook został usunięty. Twoje dane nadal są w folderze Dokumenty\Torqbook."
LangString KEPT ${LANG_RUSSIAN} "Torqbook удалён. Ваши записи остались в папке Документы\Torqbook."
LangString KEPT ${LANG_TURKISH} "Torqbook kaldırıldı. Kayıtların Belgeler\Torqbook klasöründe duruyor."

!macro MustBeClosed un
Function ${un}MustBeClosed
  again:
  nsExec::Exec 'cmd /c tasklist /FI "IMAGENAME eq ${APP}.exe" /NH | find /I "${APP}.exe"'
  Pop $0
  ${If} $0 == 0
    IfSilent 0 +3
      SetErrorLevel 3
      Quit
    MessageBox MB_RETRYCANCEL|MB_ICONINFORMATION "$(RUNNING)" IDRETRY again
    Quit
  ${EndIf}
FunctionEnd
!macroend
!insertmacro MustBeClosed ""
!insertmacro MustBeClosed "un."

Function .onInit
  SetShellVarContext current
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${APP}"
  ${IfNot} ${AtLeastWin10}
  ${OrIfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "$(WINDOWS)" /SD IDOK
    SetErrorLevel 2
    Quit
  ${EndIf}
  ReadRegStr $Installed HKCU "${KEY}" "DisplayVersion"
  ${If} $Installed != ""
    ${VersionCompare} "$Installed" "${VERSION}" $0
    ${If} $0 == 1
      MessageBox MB_OK|MB_ICONINFORMATION "$(NEWER)" /SD IDOK
      SetErrorLevel 4
      Quit
    ${EndIf}
  ${EndIf}
FunctionEnd

Section "Install"
  Call MustBeClosed
  ; The old version is set aside first and comes back if anything goes wrong.
  RMDir /r "$INSTDIR.old"
  ${If} ${FileExists} "$INSTDIR\*.*"
    SetOutPath "$LOCALAPPDATA\Programs"
    ClearErrors
    Rename "$INSTDIR" "$INSTDIR.old"
    ${If} ${Errors}
      MessageBox MB_OK|MB_ICONSTOP "$(FAILED)" /SD IDOK
      SetErrorLevel 5
      Quit
    ${EndIf}
  ${EndIf}
  SetOutPath "$INSTDIR"
  ClearErrors
  File /r "out/Torqbook-win32-x64/*.*"
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} ${Errors}
  ${OrIfNot} ${FileExists} "$INSTDIR\${APP}.exe"
    SetOutPath "$LOCALAPPDATA\Programs"
    RMDir /r "$INSTDIR"
    Rename "$INSTDIR.old" "$INSTDIR"
    MessageBox MB_OK|MB_ICONSTOP "$(FAILED)" /SD IDOK
    SetErrorLevel 6
    Quit
  ${EndIf}
  RMDir /r "$INSTDIR.old"

  CreateShortCut "$DESKTOP\${APP}.lnk" "$INSTDIR\${APP}.exe"
  CreateShortCut "$SMPROGRAMS\${APP}.lnk" "$INSTDIR\${APP}.exe"
  WriteRegStr HKCU "${KEY}" "DisplayName" "${APP}"
  WriteRegStr HKCU "${KEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${KEY}" "Publisher" "Emir Karatekin"
  WriteRegStr HKCU "${KEY}" "DisplayIcon" "$INSTDIR\${APP}.exe"
  WriteRegStr HKCU "${KEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${KEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${KEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${KEY}" "NoModify" 1
  WriteRegDWORD HKCU "${KEY}" "NoRepair" 1
  SectionGetSize 0 $0
  WriteRegDWORD HKCU "${KEY}" "EstimatedSize" $0
SectionEnd

Function un.onInit
  SetShellVarContext current
  ; Only the known folder is ever removed.
  StrCpy $INSTDIR "$LOCALAPPDATA\Programs\${APP}"
FunctionEnd

Section "Uninstall"
  Call un.MustBeClosed
  SetOutPath "$TEMP"
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\${APP}.lnk"
  Delete "$SMPROGRAMS\${APP}.lnk"
  DeleteRegKey HKCU "${KEY}"
  MessageBox MB_OK|MB_ICONINFORMATION "$(KEPT)" /SD IDOK
SectionEnd
