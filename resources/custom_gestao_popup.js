(function () {
    'use strict';

    function esc(v) {
        return String(v == null ? '' : v)
            .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
            .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
    }

    function n(v) {
        if (v === null || v === undefined || v === '') return 0;
        var x = Number(String(v).replace(',','.'));
        return isNaN(x) ? 0 : x;
    }

    function firstBySuffix(p, suffixes) {
        var keys = Object.keys(p || {});
        for (var s = 0; s < suffixes.length; s++) {
            var suffix = suffixes[s];
            if (Object.prototype.hasOwnProperty.call(p, suffix)) return p[suffix];
            for (var i = 0; i < keys.length; i++) {
                if (keys[i].endsWith('_' + suffix) || keys[i].endsWith(suffix)) {
                    var v = p[keys[i]];
                    if (v !== null && v !== undefined && v !== '') return v;
                }
            }
        }
        return '';
    }

    function parseSituacoes(texto) {
        if (!texto) return [];
        return String(texto).split('|').map(function(item){
            item = item.trim();
            var m = item.match(/^(.*?):\s*(\d+)\s*$/);
            if (!m) return null;
            return {nome:m[1].trim(), qtd:Number(m[2])};
        }).filter(Boolean);
    }

    function renderSituacoes(texto) {
        var itens = parseSituacoes(texto);
        if (!itens.length) return '<div class="gp-empty">Sem situações detalhadas para exibir.</div>';
        return '<div class="gp-situacoes">' + itens.map(function(it){
            var exec = /^em execução$/i.test(it.nome) ? ' gp-exec' : '';
            return '<div class="gp-sit' + exec + '"><span>' + esc(it.nome) + '</span><b>' + esc(it.qtd) + '</b></div>';
        }).join('') + '</div>';
    }

    function parseEntidades(texto) {
        if (!texto) return [];
        return String(texto).split('||').map(function(raw){
            raw = raw.trim();
            if (!raw) return null;
            var nome = raw;
            var tipo = '';
            var qtd = '';
            var repasse = '';
            var id = '';
            var mi = raw.match(/\s—\sCNPJ\/ID:\s*(.+)$/i);
            if (mi) { id = mi[1].trim(); raw = raw.substring(0, mi.index).trim(); }
            var mr = raw.match(/\s—\srepasse\s(.+)$/i);
            if (mr) { repasse = mr[1].trim(); raw = raw.substring(0, mr.index).trim(); }
            var mq = raw.match(/\s—\s(\d+)\s+propostas?\s*$/i);
            if (mq) { qtd = mq[1]; raw = raw.substring(0, mq.index).trim(); }
            var mt = raw.match(/\s\[([^\]]+)\]\s*$/);
            if (mt) { tipo = mt[1].trim(); raw = raw.substring(0, mt.index).trim(); }
            nome = raw;
            return {nome:nome,tipo:tipo,qtd:qtd,repasse:repasse,id:id};
        }).filter(Boolean);
    }

    function renderEntidades(texto, qtdDeclarada) {
        var itens = parseEntidades(texto);
        if (!itens.length) return '<div class="gp-empty">Não há relação de entidades disponível.</div>';
        var labelCount = n(qtdDeclarada) || itens.length;
        var html = '<details class="gp-details"><summary>Ver entidades (' + esc(labelCount) + ')</summary><div class="gp-entities">';
        html += itens.map(function(e){
            var tipo = e.tipo && e.tipo !== 'OUTRO' ? e.tipo : 'Outro proponente';
            var metas = [];
            if (e.qtd) metas.push(e.qtd + ' propostas');
            if (e.repasse) metas.push('repasse ' + e.repasse);
            return '<div class="gp-entity">' +
                '<div class="gp-entity-name">' + esc(e.nome) + '</div>' +
                '<div class="gp-entity-meta">' + esc(tipo) + (metas.length ? ' · ' + esc(metas.join(' · ')) : '') + '</div>' +
                (e.id ? '<div class="gp-entity-id">CNPJ/ID: ' + esc(e.id) + '</div>' : '') +
                '</div>';
        }).join('');
        html += '</div></details>';
        return html;
    }

    function financeiro(p) {
        var rows = [
            ['Valor global', firstBySuffix(p,['MUN_VL_GLOBAL_EXEC_FMT'])],
            ['Repasse', firstBySuffix(p,['MUN_VL_REPASSE_EXEC_FMT'])],
            ['Contrapartida', firstBySuffix(p,['MUN_VL_CONTRAP_EXEC_FMT'])],
            ['Desembolsado', firstBySuffix(p,['MUN_VL_DESEMB_EXEC_FMT'])],
            ['Saldo em conta', firstBySuffix(p,['MUN_VL_SALDO_EXEC_FMT'])]
        ].filter(function(r){ return r[1] !== '' && r[1] !== null && r[1] !== undefined; });
        if (!rows.length) return '<div class="gp-empty">Sem valores financeiros disponíveis para instrumentos municipais em execução.</div>';
        return '<div class="gp-fin">' + rows.map(function(r){
            return '<div class="gp-fin-row"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b></div>';
        }).join('') + '</div>';
    }

    function whatsappHref(p, municipio, uf, munExec, ai, af) {
        var link = firstBySuffix(p,['LINK_WHATSAPP']);
        if (link) {
            var m = String(link).match(/href=["']([^"']+)["']/i);
            if (m) return m[1];
            if (/^https?:\/\//i.test(String(link))) return String(link);
        }
        var msg = 'Olá! Gostaria de solicitar uma análise detalhada sobre os convênios do município de ' + municipio + '/' + uf + '.\n\n' +
                  'Convênios em execução indicados no mapa: ' + munExec + '.\n' +
                  'Período analisado: ' + ai + '–' + af + '.\n\nGostaria de receber mais informações.';
        return 'https://wa.me/5584996743107?text=' + encodeURIComponent(msg);
    }

    function buildPopup(feature) {
        var p = feature.getProperties ? feature.getProperties() : {};
        var municipio = p.NM_MUN || firstBySuffix(p,['MUNICIPIO']) || 'Município';
        var uf = p.SIGLA_UF || firstBySuffix(p,['UF']) || '';
        var ai = firstBySuffix(p,['ANO_INICIAL']) || '2021';
        var af = firstBySuffix(p,['ANO_FINAL']) || '2026';

        var total = n(firstBySuffix(p,['QTD_TOTAL']));
        var totalExec = n(firstBySuffix(p,['QTD_EM_EXECUCAO']));
        var munTotal = n(firstBySuffix(p,['MUN_QTD_TOTAL']));
        var munExec = n(firstBySuffix(p,['MUN_QTD_EM_EXECUCAO']));
        var outTotal = n(firstBySuffix(p,['OUT_QTD_TOTAL','OUT_QTD_PROPOSTAS_PROPONENTES']));
        var outExec = n(firstBySuffix(p,['OUT_QTD_EM_EXECUCAO']));
        var outProp = n(firstBySuffix(p,['OUT_QTD_PROPONENTES']));
        var outRepFmt = firstBySuffix(p,['OUT_VL_REPASSE_PROPONENTES_FMT']);
        var munSit = firstBySuffix(p,['MUN_RESUMO_SITUACOES']);
        var outSit = firstBySuffix(p,['OUT_RESUMO_SITUACOES']);
        var outEnt = firstBySuffix(p,['OUT_RESUMO_PROPONENTES']);

        var html = '<div class="gp-popup">';
        html += '<div class="gp-head"><h2>' + esc(municipio) + '</h2><div class="gp-sub">' + esc(uf) + ' · ' + esc(ai) + '–' + esc(af) + '</div></div>';
        html += '<div class="gp-body">';

        html += '<section class="gp-card gp-territorio"><div class="gp-card-head"><div class="gp-card-title">Visão do território</div></div><div class="gp-card-body">';
        html += '<div class="gp-kpis"><div class="gp-kpi"><b>' + esc(total) + '</b><span>propostas/instrumentos no território</span></div>' +
                '<div class="gp-kpi"><b>' + esc(totalExec) + '</b><span>em execução no território</span></div></div>';
        html += '</div></section>';

        html += '<section class="gp-card gp-municipal"><div class="gp-card-head"><div class="gp-card-title">Gestão Municipal</div><span class="gp-badge">' + esc(munExec) + ' em execução</span></div><div class="gp-card-body">';
        html += '<div class="gp-kpis"><div class="gp-kpi"><b>' + esc(munTotal) + '</b><span>propostas/instrumentos da gestão municipal</span></div>' +
                '<div class="gp-kpi"><b>' + esc(munExec) + '</b><span>instrumentos municipais em execução</span></div></div>';
        html += '<div class="gp-section-title">Situações da gestão municipal</div>' + renderSituacoes(munSit);
        html += '<div class="gp-section-title">Valores dos instrumentos municipais em execução</div>' + financeiro(p);
        html += '</div></section>';

        html += '<section class="gp-card gp-outros"><div class="gp-card-head"><div class="gp-card-title">Outros Proponentes no Município</div><span class="gp-badge">' + esc(outExec) + ' em execução</span></div><div class="gp-card-body">';
        if (outProp || outTotal || outExec) {
            html += '<div class="gp-kpis"><div class="gp-kpi"><b>' + esc(outProp) + '</b><span>outros proponentes identificados</span></div>' +
                    '<div class="gp-kpi"><b>' + esc(outTotal) + '</b><span>propostas/instrumentos dos outros proponentes</span></div></div>';
            if (outRepFmt) html += '<div class="gp-section-title">Repasse associado</div><div class="gp-fin"><div class="gp-fin-row"><span>Repasse das propostas</span><b>' + esc(outRepFmt) + '</b></div></div>';
            html += '<div class="gp-section-title">Situações dos outros proponentes</div>' + renderSituacoes(outSit);
            html += renderEntidades(outEnt, outProp);
        } else {
            html += '<div class="gp-empty">Não foram localizados outros proponentes neste município no período analisado.</div>';
        }
        html += '</div></section>';
        html += '</div>';

        var href = whatsappHref(p, municipio, uf, munExec, ai, af);
        html += '<div class="gp-cta"><a href="' + esc(href) + '" target="_blank" rel="noopener">💬 Solicitar análise detalhada</a>' +
                '<div class="gp-note">Consulta consolidada. O detalhamento individual dos instrumentos pode ser solicitado pelo canal acima.</div></div>';
        html += '</div>';
        return html;
    }

    function install() {
        if (typeof map === 'undefined' || !map || typeof overlayPopup === 'undefined') return;
        map.on('singleclick', function(evt) {
            setTimeout(function(){
                var hit = null;
                map.forEachFeatureAtPixel(evt.pixel, function(feature, layer){
                    if (!hit && layer && (layer.get('interactive') || layer.get('interactive') === undefined)) {
                        var p = feature.getProperties ? feature.getProperties() : {};
                        if (p && (p.NM_MUN || p.SIGLA_UF)) hit = feature;
                    }
                });
                if (!hit) return;
                try {
                    content.innerHTML = buildPopup(hit);
                    container.style.display = 'block';
                    overlayPopup.setPosition(evt.coordinate);
                } catch (e) {
                    if (window.console) console.error('Erro ao montar popup de gestão:', e);
                }
            }, 0);
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', install);
    } else {
        install();
    }
})();
