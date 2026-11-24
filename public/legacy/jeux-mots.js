// Listes de mots des jeux de L'envers (sans accents, en majuscules).
window.LENVERS_JEUX_MOTS = {
    // « Le mot du jour » : mots courants de 5 lettres.
    motDuJour: [
        "ABIME", "ACIER", "ADIEU", "AGILE", "AIMER", "ALBUM", "ALLER", "AMOUR", "ANGLE", "APPEL",
        "ARBRE", "ARENE", "ASTRE", "ATOME", "AVION", "AVRIL", "BALLE", "BANDE", "BARBE", "BATON",
        "BELLE", "BETON", "BIJOU", "BILAN", "BLANC", "BLEUE", "BOIRE", "BOITE", "BONNE", "BRAVE",
        "BREVE", "BRISE", "BRUIT", "CABLE", "CADRE", "CALME", "CANAL", "CARTE", "CASSE", "CAUSE",
        "CHAIR", "CHAMP", "CHANT", "CHAUD", "CHIEN", "CHOSE", "CLAIR", "COEUR", "COLLE", "CONTE",
        "CORPS", "COUPE", "COURS", "CRANE", "CREME", "CRISE", "CROIX", "CYCLE", "DANSE", "DEBUT",
        "DENSE", "DOIGT", "DOUCE", "DOUTE", "DRAME", "DROIT", "ECOLE", "ECRAN", "EFFET", "ELEVE",
        "ENVIE", "EPAIS", "ESSAI", "ETAGE", "ETUDE", "EXACT", "FABLE", "FACON", "FAIRE", "FAUTE",
        "FEMME", "FERME", "FIBRE", "FILLE", "FINAL", "FLEUR", "FORCE", "FORET", "FORME", "FORTE",
        "FOULE", "FRAIS", "FRERE", "FRUIT", "GARDE", "GLACE", "GLOBE", "GRAIN", "GRAND", "GRAVE",
        "GUIDE", "HABIT", "HAUTE", "HERBE", "HEURE", "HIVER", "HOMME", "HOTEL", "HUILE", "IDEAL",
        "IMAGE", "JAUNE", "JEUNE", "JOUER", "JUGER", "JUSTE", "LAINE", "LAMPE", "LANCE", "LARGE",
        "LARME", "LEGER", "LIBRE", "LIGNE", "LIVRE", "LOCAL", "LOGER", "LOURD", "LUTTE", "MAGIE",
        "MAIRE", "MARDI", "MATCH", "MEDIA", "MERCI", "METRO", "MIEUX", "MONDE", "MORAL", "MOTIF",
        "MOYEN", "MUSEE", "NAGER", "NEIGE", "NOBLE", "NOIRE", "NUAGE", "OCEAN", "ODEUR", "OFFRE",
        "OMBRE", "ONCLE", "ORAGE", "ORDRE", "OUTIL", "PAIRE", "PANNE", "PARTI", "PASSE", "PATTE",
        "PAUSE", "PAYER", "PECHE", "PEINE", "PERLE", "PETIT", "PHASE", "PIANO", "PIECE", "PISTE",
        "PLACE", "PLAGE", "PLEIN", "PLUIE", "POCHE", "POEME", "POINT", "POMME", "PORTE", "POSTE",
        "POUCE", "PRIME", "PRISE", "PRIVE", "PROSE", "PUITS", "QUAND", "QUART", "QUETE", "RADIO",
        "RAYON", "REGLE", "REINE", "RESTE", "RICHE", "ROBOT", "ROMAN", "RONDE", "ROUGE", "ROUTE",
        "RUGBY", "SABLE", "SALLE", "SALON", "SAUCE", "SCENE", "SEMER", "SIGNE", "SOEUR", "SOLDE",
        "SOMME", "SONDE", "SOUPE", "SPORT", "STADE", "STYLE", "SUCRE", "SUJET", "TABLE", "TACHE",
        "TAPIS", "TARIF", "TASSE", "TEMPS", "TERRE", "TEXTE", "THEME", "TIGRE", "TIRER", "TITRE",
        "TOILE", "TOMBE", "TOTAL", "TOUTE", "TRAIN", "TRAIT", "TRIBU", "TROIS", "TUILE", "USINE",
        "UTILE", "VAGUE", "VALSE", "VASTE", "VEINE", "VENIR", "VENTE", "VERRE", "VERTE", "VIDEO",
        "VIEUX", "VILLE", "VIRUS", "VITRE", "VIVRE", "VOILE", "VOTER", "ZEBRE", "PLUME", "NAVET",
        "BOURG", "CANOT", "CIDRE", "DUVET", "FLUTE", "GAZON", "LUNDI", "JEUDI", "MATIN", "NOTRE",
        "PRIER", "SIROP", "TENIR", "VOEUX", "ZESTE"
    ].filter((mot, index, liste) => /^[A-Z]{5}$/.test(mot) && liste.indexOf(mot) === index),

    // Mots mêlés : un thème par jour (mots de 4 à 10 lettres).
    themes: [
        { titre: "Le Nord", mots: ["LILLE", "ROUBAIX", "TOURCOING", "BRADERIE", "BEFFROI", "TERRIL", "CARNAVAL", "MOULES", "FRITES", "WELSH", "ESTAMINET", "CHICON"] },
        { titre: "Le sport", mots: ["MATCH", "STADE", "ARBITRE", "BALLON", "MAILLOT", "VICTOIRE", "RECORD", "PODIUM", "MEDAILLE", "TRIBUNE", "SUPPORTER", "SPRINT"] },
        { titre: "La planète", mots: ["CLIMAT", "FORET", "OCEAN", "GLACIER", "RECYCLAGE", "ENERGIE", "SOLAIRE", "EOLIENNE", "ABEILLE", "CARBONE", "RIVIERE", "BANQUISE"] },
        { titre: "La culture", mots: ["CINEMA", "THEATRE", "MUSEE", "CONCERT", "ROMAN", "FESTIVAL", "PEINTURE", "OPERA", "SCENE", "ARTISTE", "EXPOSITION", "POESIE"] },
        { titre: "La politique", mots: ["ELECTION", "DEPUTE", "SENAT", "MAIRE", "VOTE", "BUDGET", "MINISTRE", "DEBAT", "REFORME", "SCRUTIN", "MAJORITE", "MANDAT"] },
        { titre: "L’économie", mots: ["BOURSE", "EMPLOI", "SALAIRE", "INFLATION", "MARCHE", "ENTREPRISE", "IMPOT", "CROISSANCE", "BANQUE", "EXPORT", "COMMERCE", "EPARGNE"] },
        { titre: "Les médias", mots: ["JOURNAL", "ARTICLE", "PODCAST", "RADIO", "VIDEO", "REPORTAGE", "INTERVIEW", "EDITO", "TITRE", "SOURCE", "ENQUETE", "DIRECT"] },
        { titre: "Le monde", mots: ["EUROPE", "AFRIQUE", "ASIE", "FRONTIERE", "DIPLOMATIE", "SOMMET", "TRAITE", "CAPITALE", "PAIX", "ACCORD", "NATIONS", "AMBASSADE"] }
    ]
};
