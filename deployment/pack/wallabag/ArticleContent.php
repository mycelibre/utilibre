<?php

namespace Wallabag\Twig;

use Dom\HTMLDocument;

final class ArticleContent
{
    /**
     * Keep reader markup while separating article data from the UI's
     * Stimulus controller, action, target, and value attributes.
     */
    public static function forReader(?string $content): string
    {
        if (null === $content || '' === $content) {
            return '';
        }

        $document = HTMLDocument::createFromString($content, \LIBXML_NOERROR, 'UTF-8');
        $body = $document->querySelector('body');
        if (null === $body) {
            return '';
        }

        foreach ($body->querySelectorAll('template') as $template) {
            $template->remove();
        }

        foreach ($body->querySelectorAll('*') as $element) {
            foreach (iterator_to_array($element->attributes) as $attribute) {
                if (0 === strncasecmp($attribute->name, 'data-', 5)) {
                    $element->removeAttributeNode($attribute);
                }
            }
        }

        return $body->innerHTML;
    }
}
